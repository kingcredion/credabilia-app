// Signature reviews and listing drafts ask the better model first. If it fails for any reason, the everyday model (CERTIFICATE_AI_MODEL, already in
// the request) answers instead, so nobody is left without a result. The same file is copied into each function that uses it.
export const BEST_MODEL = 'gpt-6.3-astra';
const URL_RESPONSES = 'https://api.openai.com/v1/responses';
// The better model thinks before it answers, and the thinking counts against the same length limit as the answer.
const THINKING_ROOM = 4000;

export function bestModelFetcher({ env, fetcher = fetch, log = console, timeoutMs = 40000 }) {
  return async (url, init) => {
    if (url !== URL_RESPONSES) return fetcher(url, init);
    const best = env('BEST_AI_MODEL') || BEST_MODEL;
    try {
      const body = JSON.parse(init.body);
      const response = await fetcher(url, { ...init, signal: AbortSignal.timeout(timeoutMs), body: JSON.stringify({ ...body, model: best, reasoning: { effort: 'low' }, max_output_tokens: (body.max_output_tokens || 0) + THINKING_ROOM }) });
      if (response.ok) {
        const result = await response.json();
        if (result.status === 'completed' && (result.output || []).some(item => item.type === 'message')) { log.log('ai model used: ' + best); return Response.json(result); }
        log.warn('ai model ' + best + ' gave no answer: ' + result.status);
      } else log.warn('ai model ' + best + ' refused: ' + response.status);
    } catch (err) { log.warn('ai model ' + best + ' failed: ' + (err?.name || 'error')); }
    log.log('ai model used: everyday');
    return fetcher(url, { ...init, signal: AbortSignal.timeout(60000) });
  };
}
