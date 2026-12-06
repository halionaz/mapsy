import {
  ApiError,
  FinishReason,
  GoogleGenAI,
  MediaResolution,
  ThinkingLevel,
} from 'npm:@google/genai@3.7.0'

import { withRetry } from './retry.ts'
import { LLM_TIMEOUT_MS, type LlmRequest, type ProviderReply, type Route } from '../types.ts'

const LEVELS: Record<string, ThinkingLevel> = {
  off: ThinkingLevel.MINIMAL,
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
}

export async function callGoogle(
  route: Route,
  request: LlmRequest,
  apiKey: string,
  signal: AbortSignal,
): Promise<ProviderReply> {
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: LLM_TIMEOUT_MS } })
  // 과부하(503)·순간 한도(429)·서버 오류(500)에 한 번만 다시 묻는다 — 다른 두 SDK의
  // `maxRetries: 1`과 같은 정도. Gemini는 실측에서 35건 중 4건이 503이었다.
  const retryable = (failure: unknown) =>
    failure instanceof ApiError && [429, 500, 503].includes(failure.status)
  const response = await withRetry(signal, retryable, () =>
    client.models.generateContent({
      model: route.model,
      contents: [
        {
          role: 'user',
          parts: request.parts.map((part) =>
            'text' in part
              ? { text: part.text }
              : { inlineData: { mimeType: part.image.mediaType, data: part.image.data } },
          ),
        },
      ],
      config: {
        systemInstruction: request.system,
        maxOutputTokens: request.maxOutputTokens,
        responseMimeType: 'application/json',
        responseJsonSchema: request.schema.schema,
        thinkingConfig: { thinkingLevel: LEVELS[route.effort] },
        abortSignal: signal,
        mediaResolution:
          request.imageDetail === 'low'
            ? MediaResolution.MEDIA_RESOLUTION_LOW
            : MediaResolution.MEDIA_RESOLUTION_HIGH,
      },
    }),
  )

  const usage = response.usageMetadata
  const reasoning = usage?.thoughtsTokenCount ?? 0
  const finish = response.candidates?.[0]?.finishReason
  return {
    text: response.text ?? '',
    usage: {
      input: usage?.promptTokenCount ?? 0,
      cachedInput: usage?.cachedContentTokenCount ?? 0,
      // Gemini는 추론(thoughts)을 candidates와 따로 센다. 둘 다 출력 단가다.
      output: (usage?.candidatesTokenCount ?? 0) + reasoning,
      reasoning,
    },
    incomplete: finish === FinishReason.STOP ? null : (finish ?? 'unknown'),
  }
}
