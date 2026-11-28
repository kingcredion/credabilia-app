// Fire-and-forget push sender, called only by notify_push() via pg_net (server-to-server, hence
// the shared-secret header instead of a Supabase user JWT -- matches the stripe-webhook/
// shippo-webhook pattern of verifying the caller with the request's own signature scheme).
// Sends to every browser the target user has subscribed on (web push) and every phone with the app
// (Apple and Firebase). When a browser, Apple or Google says one is gone, it's deleted here rather
// than retried forever. Each kind only runs once its keys are set, so a missing one never stops the others.
export function createHandler({createClient,env,sendPush,sendApns,sendFcm}) {
  const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type, x-push-secret','Access-Control-Allow-Methods':'POST, OPTIONS'};
  const reply=(body,status=200)=>Response.json(body,{status,headers:cors});
  return async request=>{
    if(request.method==='OPTIONS') return new Response(null,{status:204,headers:cors});
    if(request.method!=='POST') return reply({error:'Use POST.'},405);
    try {
      if(!env('PUSH_TRIGGER_SECRET') || request.headers.get('x-push-secret')!==env('PUSH_TRIGGER_SECRET')) return reply({error:'Unauthorized.'},401);
      const web=!!(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY'));
      const apple=sendApns && env('APNS_KEY_P8') && env('APNS_KEY_ID') && env('APNS_TEAM_ID')
        ? {keyP8:env('APNS_KEY_P8'),keyId:env('APNS_KEY_ID').trim(),teamId:env('APNS_TEAM_ID').trim()} : null;
      const google=sendFcm && env('FCM_SERVICE_ACCOUNT') ? {serviceAccount:env('FCM_SERVICE_ACCOUNT')} : null;
      if(!web && !apple && !google) return reply({error:'Push notifications are not connected yet.'},503);

      const text=await request.text(); if(text.length>4096) return reply({error:'Invalid request.'},400);
      let body;try{body=JSON.parse(text);}catch{return reply({error:'Invalid request.'},400);}
      const userId=body?.user_id, title=String(body?.title||'').slice(0,120), message=String(body?.body||'').slice(0,500), url=String(body?.url||'/').slice(0,300);
      if(typeof userId!=='string' || !title) return reply({error:'Invalid request.'},400);

      const client=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'));
      let sent=0,removed=0,failed=0;
      const problems=new Set();

      if(web) {
        const {data:subs,error}=await client.from('push_subscriptions').select('endpoint,p256dh,auth').eq('user_id',userId);
        if(error) return reply({error:'Could not read subscriptions.'},500);
        const payload=JSON.stringify({title,body:message,url});
        for(const sub of subs||[]) {
          try {
            await sendPush({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},payload,{
              vapidPublicKey:env('VAPID_PUBLIC_KEY'),vapidPrivateKey:env('VAPID_PRIVATE_KEY'),vapidSubject:env('VAPID_SUBJECT')||'mailto:kingcredion@credabilia.com',
            });
            sent++;
          } catch(err) {
            if(err?.statusCode===404 || err?.statusCode===410) { await client.from('push_subscriptions').delete().eq('endpoint',sub.endpoint); removed++; }
            else { failed++; problems.add('web '+(Number(err?.statusCode)||'error')); }
          }
        }
      }

      if(apple || google) {
        const {data:devices,error}=await client.from('push_devices').select('platform,token').eq('user_id',userId);
        if(error) return reply({error:'Could not read devices.'},500);
        await Promise.all((devices||[]).map(async device=>{
          const send=device.platform==='ios'?(apple&&(()=>sendApns(device.token,{title,body:message,url},apple))):(google&&(()=>sendFcm(device.token,{title,body:message,url},google)));
          if(!send) { problems.add(device.platform+' not connected yet'); return; }
          try { await send(); sent++; }
          catch(err) {
            if(err?.gone) { await client.from('push_devices').delete().eq('token',device.token); removed++; }
            else failed++;
            // Short reason codes only (for example "ios 403 InvalidProviderToken"), never a device token or a key.
            problems.add(/^(ios|android)( [A-Za-z0-9_ -]+)?$/.test(err?.message||'')?err.message:device.platform+' error');
          }
        }));
      }
      return reply({sent,removed,failed,...(problems.size?{problems:[...problems].slice(0,6)}:{})});
    } catch {return reply({error:'Push notification is temporarily unavailable.'},503);}
  };
}
