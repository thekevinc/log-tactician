import axios from 'axios';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type OpenRouterOptions = {
  model?: string;
  referer?: string;
  appName?: string;
};

export async function chatComplete(
  messages: ChatMessage[],
  options: OpenRouterOptions = {}
): Promise<{ content: string; model: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('Missing OPENROUTER_API_KEY in environment');
  }

  const model = options.model || process.env.OPENROUTER_MODEL;
  if (!model) {
    throw new Error('Missing OPENROUTER_MODEL in environment');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  const referer = options.referer || process.env.OPENROUTER_SITE_URL;
  if (referer) headers['HTTP-Referer'] = referer;
  const appName = options.appName || process.env.OPENROUTER_APP_NAME || 'log-tactician';
  if (appName) headers['X-Title'] = appName;

  try {
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model,
        messages,
        temperature: 0.3,
        max_tokens: 10000, // TODO make this configurable
      },
      { headers }
    );

    const choice = response.data?.choices?.[0];
    const content: string = choice?.message?.content ?? '';
    const usedModel: string = response.data?.model ?? model;
    return { content, model: usedModel };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const statusText = error.response?.statusText;
      const errorData = error.response?.data;

      let errorMessage = `OpenRouter API request failed: ${status || 'Unknown'} ${statusText || ''}`;

      // Try to extract meaningful error message from response
      if (errorData?.error) {
        if (typeof errorData.error === 'string') {
          errorMessage += `\nError: ${errorData.error}`;
        } else if (errorData.error.message) {
          errorMessage += `\nError: ${errorData.error.message}`;
        }
      }

      // Add additional context for common errors
      if (status === 400) {
        errorMessage += `\n\nThis usually means the request was malformed or too large.`;
        if (errorData?.error?.type === 'invalid_request_error') {
          errorMessage += ` Check if your input data is too large or contains invalid content.`;
        }
        // Log the full error response for debugging
        console.error('Full OpenRouter error response:', JSON.stringify(errorData, null, 2));
      } else if (status === 401) {
        errorMessage += `\n\nPlease check your OPENROUTER_API_KEY environment variable.`;
      } else if (status === 429) {
        errorMessage += `\n\nRate limit exceeded. Please wait a moment and try again.`;
      } else if (status && status >= 500) {
        errorMessage += `\n\nOpenRouter service is experiencing issues. Please try again later.`;
      }

      throw new Error(errorMessage);
    } else {
      // Handle non-Axios errors
      throw new Error(
        `OpenRouter request failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
