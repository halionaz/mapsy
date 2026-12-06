import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0'

import { LLM_TIMEOUT_MS, type LlmRequest, type ProviderReply, type Route } from '../types.ts'

export async function callAnthropic(
  route: Route,
  request: LlmRequest,
  apiKey: string,
  signal: AbortSignal,
): Promise<ProviderReply> {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: LLM_TIMEOUT_MS })
  const response = await client.messages.create(
    {
      model: route.model,
      max_tokens: request.maxOutputTokens,
      system: request.system,
      // 추론을 끄는 값이 모델마다 다르다 — Sonnet 5.5는 `disabled`를 거절하고 `between_tools`를 받는다.
      // 도구를 쓰지 않는 호출이라 둘 다 추론 없이 답한다.
      ...(route.effort === 'off'
        ? {
            thinking: route.model.startsWith('claude-sonnet')
              ? { type: 'between_tools' as const }
              : { type: 'disabled' as const },
          }
        : {}),
      output_config: {
        ...(route.effort === 'off' ? {} : { effort: route.effort as 'low' | 'medium' | 'high' }),
        format: { type: 'json_schema', schema: request.schema.schema },
      },
      messages: [
        {
          role: 'user',
          // Anthropic은 사진 해상도 옵션이 없다 — 긴 변 기준으로 서버가 줄인다. 비용을 줄이려면
          // 보내기 전에 줄여야 한다.
          content: request.parts.map((part) =>
            'text' in part
              ? { type: 'text' as const, text: part.text }
              : {
                  type: 'image' as const,
                  source: {
                    type: 'base64' as const,
                    media_type: part.image.mediaType,
                    data: part.image.data,
                  },
                },
          ),
        },
      ],
    },
    { signal },
  )

  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : []))
  const usage = response.usage
  const cachedInput = usage.cache_read_input_tokens ?? 0
  return {
    text: text.join(''),
    usage: {
      // Anthropic의 input_tokens는 캐시 읽기·쓰기를 뺀 나머지다.
      input: usage.input_tokens + cachedInput + (usage.cache_creation_input_tokens ?? 0),
      cachedInput,
      output: usage.output_tokens,
      reasoning: usage.output_tokens_details?.thinking_tokens ?? 0,
    },
    incomplete: response.stop_reason === 'end_turn' ? null : response.stop_reason,
  }
}
