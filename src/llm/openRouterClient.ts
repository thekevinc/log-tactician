import axios from 'axios';
import { logger } from '../utils/logger';

// HTTP status codes enum for better readability
enum HttpStatus {
  // Client errors (4xx)
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401,
  RATE_LIMITED = 429,

  // Server errors (5xx)
  INTERNAL_SERVER_ERROR = 500,
  BAD_GATEWAY = 502,
  SERVICE_UNAVAILABLE = 503,
  GATEWAY_TIMEOUT = 504,
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type OpenRouterOptions = {
  model?: string;
  referer?: string;
  appName?: string;
};

// Retry configuration
const MAX_RETRIES = 5;
const BASE_DELAY_MS = 1000;

// Helper function to determine if an error is retryable
function isRetryableError(error: any): boolean {
  if (!axios.isAxiosError(error)) return false;

  const status = error.response?.status;

  // Retry on server errors (5xx) and rate limits (429)
  // Don't retry on client errors (4xx) except rate limits
  return (
    status === HttpStatus.RATE_LIMITED ||
    (status !== undefined && status >= HttpStatus.INTERNAL_SERVER_ERROR)
  );
}

// Helper function to calculate delay with exponential backoff and jitter
function calculateDelay(attempt: number): number {
  const exponentialDelay = BASE_DELAY_MS * Math.pow(2, attempt - 1);
  const jitter = Math.random() * 0.1 * exponentialDelay; // 10% jitter
  return Math.min(exponentialDelay + jitter, 30000); // Cap at 30 seconds
}

// Helper function to sleep for a given number of milliseconds
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function chatComplete(
  messages: ChatMessage[],
  options: OpenRouterOptions = {},
  maxTokens: number = 2500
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

  let lastError: any;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          model,
          messages,
          temperature: 0.4, // TODO keep fine tuning this with the system personality
          max_tokens: maxTokens,
          n: 1,
        },
        {
          headers,
          timeout: 180000,
        }
      );
      logger.debug('OpenRouter response:', JSON.stringify(response.data, null, 2));

      const choice = response.data?.choices?.[0];
      const content: string | null = choice?.message?.content ?? null;
      const usedModel: string = response.data?.model ?? model;

      // Check if we got an empty response - this should be retried
      if (!content || content.trim() === '') {
        if (attempt < MAX_RETRIES) {
          const delay = calculateDelay(attempt);
          logger.info(
            `OpenRouter request returned empty response (attempt ${attempt}/${MAX_RETRIES}). Status: ${response.status} (${response.statusText}).
              Retrying in ${Math.round(delay)}ms...`
          );
          await sleep(delay);
          continue;
        } else {
          logger.error('OpenRouter API returned empty response after all retry attempts');
          return { content: '', model: usedModel };
        }
      }

      // Log successful request (only on retries to avoid spam)
      if (attempt > 1) {
        logger.info(`OpenRouter request succeeded on attempt ${attempt}`);
      }

      return { content, model: usedModel };
    } catch (error) {
      lastError = error;

      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const statusText = error.response?.statusText;
        const errorData = error.response?.data;

        // Check if this error is retryable
        if (isRetryableError(error) && attempt < MAX_RETRIES) {
          const delay = calculateDelay(attempt);
          logger.info(
            `OpenRouter request failed (attempt ${attempt}/${MAX_RETRIES}): ${status} ${statusText}. Retrying in ${Math.round(delay)}ms...`
          );

          // Wait before retrying
          await sleep(delay);
          continue;
        }

        // If not retryable or max retries reached, handle the error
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
        if (status === HttpStatus.BAD_REQUEST) {
          errorMessage += `\n\nThis usually means the request was malformed or too large.`;
          if (errorData?.error?.type === 'invalid_request_error') {
            errorMessage += ` Check if your input data is too large or contains invalid content.`;
          }
          // Log the full error response for debugging
          logger.error('Full OpenRouter error response:', JSON.stringify(errorData, null, 2));
        } else if (status === HttpStatus.UNAUTHORIZED) {
          errorMessage += `\n\nPlease check your OPENROUTER_API_KEY environment variable.`;
        } else if (status === HttpStatus.RATE_LIMITED) {
          errorMessage += `\n\nRate limit exceeded. Please wait a moment and try again.`;
        } else if (status && status >= HttpStatus.INTERNAL_SERVER_ERROR) {
          errorMessage += `\n\nOpenRouter service is experiencing issues. Please try again later.`;
        }

        // Add retry information if we attempted retries
        if (attempt > 1) {
          errorMessage += `\n\nRequest was retried ${attempt - 1} time(s) before failing.`;
        }

        throw new Error(errorMessage);
      } else {
        // Handle non-Axios errors
        const errorMessage = `OpenRouter request failed: ${error instanceof Error ? error.message : String(error)}`;

        // Add retry information if we attempted retries
        if (attempt > 1) {
          throw new Error(
            `${errorMessage}\n\nRequest was retried ${attempt - 1} time(s) before failing.`
          );
        }

        throw new Error(errorMessage);
      }
    }
  }

  throw new Error(
    `OpenRouter request failed after ${MAX_RETRIES} attempts. Last error: ${lastError?.message || 'Unknown error'}`
  );
}
