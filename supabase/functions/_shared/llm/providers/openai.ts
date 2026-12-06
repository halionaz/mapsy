import OpenAI from 'npm:openai@7.71.0'

import { LLM_TIMEOUT_MS, type LlmRequest, type ProviderReply, type Route } from '../types.ts'

export async function callOpenAI(
  route: Route,
  request: LlmRequest,
  apiKey: string,
  signal: AbortSignal,
): Promise<ProviderReply> {
  const client = new OpenAI({ apiKey, maxRetries: 1, timeout: LLM_TIMEOUT_MS })
  const response = await client.responses.create(
    {
      model: route.model,
      instructions: request.system,
      max_output_tokens: request.maxOutputTokens,
      reasoning: {
        effort:
          route.effort === 'off' ? 'none' : (route.effort as 'minimal' | 'low' | 'medium' | 'high'),
      },
      // 대화를 OpenAI 쪽에 남기지 않는다.
      store: false,
      text: {
        format: {
          type: 'json_schema',
          name: request.schema.name,
          schema: request.schema.schema,
          strict: true,
        },
      },
      input: [
        {
          role: 'user',
          content: request.parts.map((part) =>
            'text' in part
              ? { type: 'input_text' as const, text: part.text }
              : {
                  type: 'input_image' as const,
                  detail: request.imageDetail,
                  image_url: `data:${part.image.mediaType};base64,${part.image.data}`,
                },
          ),
        },
      ],
    },
    { signal },
  )

  const usage = response.usage
  return {
    text: response.output_text,
    usage: {
      input: usage?.input_tokens ?? 0,
      cachedInput: usage?.input_tokens_details.cached_tokens ?? 0,
      output: usage?.output_tokens ?? 0,
      reasoning: usage?.output_tokens_details.reasoning_tokens ?? 0,
    },
    incomplete:
      response.status === 'completed'
        ? null
        : (response.incomplete_details?.reason ?? response.status ?? 'unknown'),
  }
}
