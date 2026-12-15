import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler } from './handler.js';
import { bestModelFetcher } from './bestModel.js';
const env = (name: string) => Deno.env.get(name);
// The photo sorter asks the better model first (bestModel.js); every other call this function makes passes straight through.
Deno.serve(createHandler({ createClient, env, fetcher: bestModelFetcher({ env, timeoutMs: 80000 }) }));
