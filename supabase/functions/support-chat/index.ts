import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler } from './handler.js';
import { bestModelFetcher } from './bestModel.js';
const env = (name: string) => Deno.env.get(name);
Deno.serve(createHandler({ createClient, env, fetcher: bestModelFetcher({ env }), factsFetcher: fetch }));
