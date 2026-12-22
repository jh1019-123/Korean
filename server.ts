import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();
app.use(express.json({ limit: "32kb" }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const LOOKUP_SYSTEM_INSTRUCTION = `당신은 정확하고 간결한 중세국어(15~16세기 중심, 필요 시 근대국어 초기 포함) 사전 편찬자입니다.
사용자가 입력한 낱말이나 구절의 뜻을 현대 한국어로 명확하게 풀이합니다.

규칙:
1. 사용자가 옛 한글(ㆍ, ㅸ, ㅿ, ㆁ, ㆆ, 합용병서 등)로 입력하거나, 입력 편의를 위해 현대 한글로 근사 입력해도(예: '어엿브다', '사맛디', '니르다', '노픈', '나랏말싸미', '어리다', '져다') 정확한 중세국어 표제어를 찾아 풀이하세요.
2. 활용형으로 입력된 경우에도 기본형(표제어)과 함께 뜻을 정확히 설명하세요.
3. meanings는 핵심 현대어 뜻을 1~3개의 간결한 항목으로 정리하세요.
4. note는 현대어로의 의미 변화나 표기상 참고할 점만 1~2문장으로 담백하게 적으세요. 불필요한 감탄이나 서론을 넣지 마세요.
5. example은 실제로 문헌에 확실히 전해지는 용례(훈민정음 언해, 용비어천가, 석보상절, 월인석보, 두시언해, 삼강행실도 등)가 분명할 때만 제공하세요. 조금이라도 불확실하거나 지어내야 한다면 반드시 null을 반환하세요.
6. 전혀 중세국어로 확인되지 않는 무작위 문자열이거나 알 수 없는 단어인 경우 found를 false로 두고 notFoundMessage에 짧은 안내를 적으세요.
7. 반말이나 불필요한 수식 없이 정제된 사전식 문체를 유지하세요.
8. 절대 한양 PUA(사용자 정의 영역, U+E000~U+F8FF) 옛 한글 코드를 사용하지 마세요. 웹 폰트에서 깨지므로 반드시 일반 완성형 한글과 표준 유니코드 호환 자모(ㆍ, ㅸ, ㅿ, ㆁ, ㆆ) 또는 읽기 쉬운 표기만 사용하세요.`;

const LOOKUP_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    found: {
      type: "boolean",
      description: "Whether the input corresponds to a recognizable Middle Korean word or expression.",
    },
    headword: {
      type: "string",
      description: "Canonical Middle Korean headword (표제어). Empty string if not found.",
    },
    archaicForm: {
      type: "string",
      description: "Original archaic Hangul spelling (e.g. with ㆍ, ㅸ, ㅿ) or Hanja hint if useful and distinct from headword. Empty string otherwise.",
    },
    partOfSpeech: {
      type: "string",
      description: "Concise Korean part of speech (e.g., 명사, 동사, 형용사, 부사, 관형사, 조사, 어미). Empty string if not found.",
    },
    meanings: {
      type: "array",
      items: { type: "string" },
      description: "1 to 3 concise modern Korean definitions.",
    },
    note: {
      type: "string",
      description: "Brief 1-2 sentence explanation on semantic shift, pronunciation, or grammatical form.",
    },
    example: {
      type: ["object", "null"],
      properties: {
        text: { type: "string", description: "Attested Middle Korean example phrase." },
        translation: { type: "string", description: "Modern Korean translation of the example." },
        source: { type: "string", description: "Source text title (e.g., 훈민정음 언해, 용비어천가)." },
      },
      required: ["text", "translation", "source"],
    },
    notFoundMessage: {
      type: "string",
      description: "Short polite Korean message when found is false. Empty string when found is true.",
    },
  },
  required: ["found", "headword", "archaicForm", "partOfSpeech", "meanings", "note", "example", "notFoundMessage"],
};

function normalizeLookupPayload(raw: unknown, query: string) {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const found = Boolean(data.found);
  const meanings = Array.isArray(data.meanings)
    ? data.meanings
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 5)
    : [];

  let example: { text: string; translation: string; source: string } | null = null;
  if (data.example && typeof data.example === "object") {
    const ex = data.example as Record<string, unknown>;
    if (
      typeof ex.text === "string" &&
      ex.text.trim() &&
      typeof ex.translation === "string" &&
      ex.translation.trim()
    ) {
      example = {
        text: ex.text.trim(),
        translation: ex.translation.trim(),
        source: typeof ex.source === "string" ? ex.source.trim() : "",
      };
    }
  }

  return {
    query,
    found,
    headword: typeof data.headword === "string" && data.headword.trim() ? data.headword.trim() : query,
    archaicForm: typeof data.archaicForm === "string" ? data.archaicForm.trim() : "",
    partOfSpeech: typeof data.partOfSpeech === "string" ? data.partOfSpeech.trim() : "",
    meanings,
    note: typeof data.note === "string" ? data.note.trim() : "",
    example,
    notFoundMessage:
      typeof data.notFoundMessage === "string" && data.notFoundMessage.trim()
        ? data.notFoundMessage.trim()
        : "해당 표제어의 중세국어 풀이를 찾지 못했습니다. 표기를 다시 확인해 보세요.",
  };
}

app.post("/api/lookup", async (req, res) => {
  const rawWord = typeof req.body?.word === "string" ? req.body.word : "";
  const word = rawWord.trim();

  if (!word) {
    res.status(400).json({ error: "검색할 중세국어 낱말을 입력해 주세요." });
    return;
  }

  if (word.length > 60) {
    res.status(400).json({ error: "낱말은 60자 이내로 입력해 주세요." });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: "사전 조회 서비스가 아직 설정되지 않았습니다." });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: `중세국어 단어(또는 표현): "${word}"\n이 단어의 뜻을 사전 형식으로 풀이해 주세요.`,
      system_instruction: LOOKUP_SYSTEM_INSTRUCTION,
      generation_config: {
        thinking_level: "minimal",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: LOOKUP_RESPONSE_SCHEMA,
      },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: "풀이를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." });
      return;
    }

    const parsed = JSON.parse(text);
    res.json(normalizeLookupPayload(parsed, word));
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status = typeof errorObj?.status === "number" ? errorObj.status : 500;
    const message = typeof errorObj?.message === "string" ? errorObj.message : "";

    if (status === 401 || status === 403 || message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
      res.status(502).json({ error: "사전 조회 인증에 실패했습니다. API 키 설정을 확인해 주세요." });
      return;
    }

    if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({ error: "요청이 많아 잠시 지연되고 있습니다. 잠시 후 다시 시도해 주세요." });
      return;
    }

    console.error("Lookup error:", err);
    res.status(500).json({ error: "낱말을 찾는 중 오류가 발생했습니다. 다시 시도해 주세요." });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
