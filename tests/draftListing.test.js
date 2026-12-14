import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createHandler} from '../supabase/functions/draft-listing/handler.js';

test('draft handler validates identity, notes, ownership and quotas, and sanitizes the model output',async()=>{
  const id='11111111-1111-4111-8111-111111111111',path=id+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
  let calls=0,quota=false,configured=true,validUser=true;
  const handler=createHandler({env:key=>key==='OPENAI_API_KEY' ? (configured?'test-key':null) : 'test',
    createClient:()=>({auth:{getUser:async()=>({data:{user:validUser?{id}:null}})},storage:{from:()=>({download:async()=>({data:new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'})})})},rpc:async()=>({error:quota?new Error('limit'):null})}),
    fetcher:async(url,options)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');const body=JSON.parse(options.body);assert.equal(body.store,false);
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
        title:'  Autographed baseball  ',description:'A vintage signed baseball.',category:'Sports',
        attributes:{item_type:'Autographed baseball',subject:null,year:'1968',condition:null,sport:'Baseball',team:null,artist:null,medium:null,dimensions:null,publisher:null,issue:null,grading_company:null,grade:null},
        tags:['Vintage','vintage',' Baseball ','x'.repeat(50),...Array.from({length:10},(_,i)=>'tag'+i)],
        price:1000000,authenticity:'genuine',url:'https://untrusted.example'
      })}]}]});}});
  const request=(body,auth=true)=>new Request('https://example.test',{method:'POST',headers:auth?{Authorization:'Bearer test'}:{},body:JSON.stringify(body)});
  assert.equal((await handler(request({notes:'A baseball'},false))).status,401);
  validUser=false;assert.equal((await handler(request({notes:'A baseball'}))).status,401);validUser=true;
  configured=false;assert.equal((await handler(request({notes:'A baseball'}))).status,503);configured=true;
  assert.equal((await handler(request({notes:'  '}))).status,400);
  assert.equal((await handler(request({notes:'A baseball',photo_path:'https://external.example'}))).status,403);
  quota=true;assert.equal((await handler(request({notes:'A baseball'}))).status,429);quota=false;
  assert.equal(calls,0);
  const result=await handler(request({notes:'A baseball',photo_path:path}));
  assert.equal(result.status,200);assert.equal(calls,1);
  const data=await result.json();
  assert.equal(data.title,'Autographed baseball');
  assert.equal(data.category,'Sports');
  assert.deepEqual(data.attributes,{item_type:'Autographed baseball',year:'1968',sport:'Baseball'});
  assert.deepEqual(data.tags,['vintage','baseball','x'.repeat(40),'tag0','tag1','tag2','tag3','tag4']);
  assert.equal('price' in data,false);assert.equal('authenticity' in data,false);assert.equal('url' in data,false);
});

test('draft handler drafts from a photo alone with no notes, and rejects when neither is given',async()=>{
  const id='11111111-1111-4111-8111-111111111111',path=id+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
  let calls=0;
  const handler=createHandler({env:key=>key==='OPENAI_API_KEY'?'test-key':'test',
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id}}})},storage:{from:()=>({download:async()=>({data:new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'})})})},rpc:async()=>({error:null})}),
    fetcher:async(url,options)=>{calls++;const body=JSON.parse(options.body);
      assert.deepEqual(body.input[0].content.map(c=>c.type),['input_image']); // no notes -> no input_text block
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
        title:'Signed jersey',description:'A red jersey, number 10.',category:'Sports',
        attributes:{item_type:null,subject:null,year:null,condition:null,sport:'Football',team:null,artist:null,medium:null,dimensions:null,publisher:null,issue:null,grading_company:null,grade:null},
        tags:[],signature:{found:false,box:null}
      })}]}]});}});
  const request=body=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify(body)});
  assert.equal((await handler(request({notes:'',photo_path:path}))).status,200);
  assert.equal(calls,1);
  assert.equal((await handler(request({notes:''}))).status,400); // neither notes nor photo
});

test('draft handler validates and clamps the signature detection box, and only returns one when a photo was sent',async()=>{
  const id='11111111-1111-4111-8111-111111111111',path=id+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
  let signaturePayload={found:true,box:{x0:0.2,y0:0.3,x1:0.6,y1:0.5}};
  const handler=createHandler({env:key=>key==='OPENAI_API_KEY'?'test-key':'test',
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id}}})},storage:{from:()=>({download:async()=>({data:new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'})})})},rpc:async()=>({error:null})}),
    fetcher:async()=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
      title:'Item',description:'A fictional item for testing.',category:'Sports',
      attributes:{item_type:null,subject:null,year:null,condition:null,sport:null,team:null,artist:null,medium:null,dimensions:null,publisher:null,issue:null,grading_company:null,grade:null},
      tags:[],signature:signaturePayload
    })}]}]})});
  const request=body=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify(body)});

  let result=await handler(request({notes:'A baseball',photo_path:path}));
  assert.deepEqual((await result.json()).signature,{found:true,box:{x0:0.2,y0:0.3,x1:0.6,y1:0.5}});

  signaturePayload={found:true,box:{x0:0.8,y0:0.2,x1:0.4,y1:0.5}}; // x1<x0: degenerate, must be treated as not found
  result=await handler(request({notes:'A baseball',photo_path:path}));
  assert.deepEqual((await result.json()).signature,{found:false,box:null});

  signaturePayload={found:true,box:{x0:-0.5,y0:0.3,x1:1.5,y1:0.5}}; // out-of-range coordinates get clamped, not rejected, as long as still ordered
  result=await handler(request({notes:'A baseball',photo_path:path}));
  assert.deepEqual((await result.json()).signature,{found:true,box:{x0:0,y0:0.3,x1:1,y1:0.5}});

  signaturePayload={found:true,box:{x0:0.2,y0:0.3,x1:0.6,y1:0.5}};
  result=await handler(request({notes:'A baseball'})); // no photo sent -- never trust a signature claim without one
  assert.deepEqual((await result.json()).signature,{found:false,box:null});
});

test('draft handler classifies marketplace fit, defaulting safely on malformed output',async()=>{
  const id='11111111-1111-4111-8111-111111111111',path=id+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
  let fitPayload={fit:'unrelated',fit_reason:'Looks like a plain pair of shoes with no collectible context.'};
  const handler=createHandler({env:key=>key==='OPENAI_API_KEY'?'test-key':'test',
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id}}})},storage:{from:()=>({download:async()=>({data:new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'})})})},rpc:async()=>({error:null})}),
    fetcher:async()=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
      title:'Item',description:'A fictional item for testing.',category:'Sports',
      attributes:{item_type:null,subject:null,year:null,condition:null,sport:null,team:null,artist:null,medium:null,dimensions:null,publisher:null,issue:null,grading_company:null,grade:null},
      tags:[],signature:{found:false,box:null},...fitPayload
    })}]}]})});
  const request=body=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify(body)});

  let result=await handler(request({notes:'A baseball',photo_path:path}));
  let data=await result.json();
  assert.equal(data.fit,'unrelated');
  assert.equal(data.fit_reason,'Looks like a plain pair of shoes with no collectible context.');

  fitPayload={fit:'clear',fit_reason:'Should be stripped since fit is clear.'};
  result=await handler(request({notes:'A baseball',photo_path:path}));
  data=await result.json();
  assert.equal(data.fit,'clear');
  assert.equal(data.fit_reason,null);

  fitPayload={fit:'not-a-real-value',fit_reason:null}; // malformed -- must default to clear, never unrelated/unsure
  result=await handler(request({notes:'A baseball',photo_path:path}));
  data=await result.json();
  assert.equal(data.fit,'clear');
  assert.equal(data.fit_reason,null);
});

test('database enforces listing draft quota and selling permission',async()=>{
  const db=new PGlite();
  const seller='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
  try{
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema public,auth to anon,authenticated;`);
    for(const file of ['202609100001_foundation.sql','202609160008_listing_draft.sql','202609300040_admin_operators.sql','202609300053_operator_quota_exemption.sql','202609300069_raise_seller_quotas.sql']) await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
    await db.query('insert into auth.users(id) values($1),($2)',[seller,other]);
    await db.query('update public.account_permissions set can_sell=false where user_id=$1',[other]);
    async function as(user,role='authenticated'){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+role);}
    await as(other);
    await assert.rejects(db.query('select public.consume_listing_draft()'),/Selling permission required/);
    await as(seller);
    for(let i=0;i<40;i++) await db.query('select public.consume_listing_draft()');
    await assert.rejects(db.query('select public.consume_listing_draft()'),/limit reached/);
    await assert.rejects(db.query('delete from public.listing_draft_usage'),/permission denied/);
  } finally { await db.close(); }
});

test('draft handler tells the model to keep opinions out of the description and drops any authenticity-opinion sentence it still writes',async()=>{
  const id='11111111-1111-4111-8111-111111111111';
  let description,instructions='';
  const handler=createHandler({env:key=>key==='OPENAI_API_KEY'?'test-key':'test',
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id}}})},storage:{from:()=>({download:async()=>({data:new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'})})})},rpc:async()=>({error:null})}),
    fetcher:async(url,options)=>{instructions=JSON.parse(options.body).instructions;return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
      title:'Signed jersey',description,category:'Sports',
      attributes:{item_type:null,subject:null,year:null,condition:null,sport:null,team:null,artist:null,medium:null,dimensions:null,publisher:null,issue:null,grading_company:null,grade:null},
      tags:[],signature:{found:false,box:null},fit:'clear',fit_reason:null
    })}]}]});}});
  const request=body=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify(body)});
  const draft=async text=>{description=text;return (await (await handler(request({notes:'A signed jersey'}))).json()).description;};

  assert.match(instructions||(await draft('x'),instructions),/DESCRIPTION RULES/);
  assert.match(instructions,/silently apply this buyer-first checklist/);
  assert.match(instructions,/never ask the seller questions, print the checklist/);
  assert.match(instructions,/Do not give authenticity opinions or signature judgments/);

  assert.equal(await draft('A red team jersey, number 10. The signature has not been validated. It is signed.'),'A red team jersey, number 10. It is signed.');
  assert.equal(await draft('Signed baseball. Authenticity is unknown. The signature appears to be genuine, but this cannot be verified.'),'Signed baseball.');
  assert.equal(await draft('Unverified autograph on a football.'),null, 'a description that is only an opinion is dropped entirely');
  assert.equal(await draft('A certificate is pictured, but the number isn’t legible and its match to this item hasn’t been verified.'),'A certificate is pictured.');
  assert.equal(await draft('The certificate number does not match the sticker number. The certificate match has not been verified.'),'The certificate number does not match the sticker number.');
  assert.equal(await draft('A certificate is pictured. The signature appears genuine.'),'A certificate is pictured.');
  assert.equal(await draft('A blue signature spans the panel, but the signer cannot be identified. A small scuff is visible.'),'A blue signature spans the panel. A small scuff is visible.');
  assert.equal(await draft('The sticker and certificate numbers differ, but the issuer is unclear.'),'The sticker and certificate numbers differ.');
  assert.equal(await draft('A signed photo. A seal is visible on the back. The issuing company can’t be determined.'),'A signed photo. A seal is visible on the back.');
  assert.equal(await draft('A framed photograph. It appears signed by Alex Example, but that name is unconfirmed.'),'A framed photograph.', 'never turn a qualified guess into a signer claim');
  assert.equal(await draft('A signed baseball. No certificate was supplied for this listing.'),'A signed baseball.');
  assert.equal(await draft('Baseball signed by the team, with a certificate of authenticity supplied by the seller.'),'Baseball signed by the team, with a certificate of authenticity supplied by the seller.', 'seller-supplied facts are not touched');
});

test('seller drafts retain visible details for matching, mismatched, unreadable and missing certificates', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const path = id + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
  const cases = [
    {
      notes: 'Fictional test item: baseball with handwritten blue signature. Seller reports signed by Alex Example. Readable sticker T123 and certificate T123 describe the baseball signature.',
      description: 'A baseball with a blue handwritten signature. The seller identifies the signer as Alex Example. The pictured certificate and item sticker both read T123; the document describes the baseball signature. Condition beyond the photographed area is unknown.',
      expected: 'A baseball with a blue handwritten signature. The seller identifies the signer as Alex Example. The pictured certificate and item sticker both read T123; the document describes the baseball signature.'
    },
    {
      notes: 'Fictional test item: baseball with handwritten blue signature. Sticker T123, certificate T456 describing a jersey.',
      description: 'A baseball with a blue handwritten signature. The pictured certificate describes a jersey and its number T456 differs from the item sticker T123. The certificate match has not been verified.',
      expected: 'A baseball with a blue handwritten signature. The pictured certificate describes a jersey and its number T456 differs from the item sticker T123.'
    },
    {
      notes: 'A small seal is visible on the document.',
      kind: 'certificate',
      description: 'A certificate with a gold seal is pictured, but the issuing company cannot be identified. Its number isn’t readable.',
      expected: 'A certificate with a gold seal is pictured.'
    },
    {
      notes: 'Framed football photo.',
      kind: 'item',
      description: 'A black handwritten signature runs diagonally across the upper half of the photograph. An oval PSA/DNA sticker is visible at the lower right, but its number is not legible. The signer’s identity, dimensions and detailed condition are unconfirmed.',
      expected: 'A black handwritten signature runs diagonally across the upper half of the photograph. An oval PSA/DNA sticker is visible at the lower right.'
    },
    {
      notes: 'Certificate close-up.',
      kind: 'certificate',
      description: 'The pictured PSA/DNA Certificate of Authenticity bears certification number AC 96803. The certificate does not identify the item or signer, and its match to the item has not been verified.',
      expected: 'The pictured PSA/DNA Certificate of Authenticity bears certification number AC 96803.'
    },
    {
      notes: 'Fictional test item: baseball with handwritten blue signature. No certificate supplied.',
      description: 'A baseball with a blue handwritten signature. The signer is unknown. No certificate was supplied for this listing.',
      expected: 'A baseball with a blue handwritten signature.'
    }
  ];
  for (const fixture of cases) {
    const handler = createHandler({
      env: key => key === 'OPENAI_API_KEY' ? 'test-key' : 'configured-model',
      createClient: () => ({
        auth: {getUser: async () => ({data: {user: {id}}})},
        storage: {from: () => ({download: async () => ({data: new Blob([new Uint8Array([255,216,255,0])], {type:'image/jpeg'})})})},
        rpc: async () => ({error:null})
      }),
      fetcher: async (url, options) => {
        const body = JSON.parse(options.body);
        assert.equal(body.model, 'configured-model');
        assert.match(body.instructions, /Does the certificate clearly match this item, and what does it cover/);
        assert.match(body.instructions, /Omit unknown details silently/);
        assert.match(body.instructions, /Never guess a signer/);
        assert.match(body.instructions, /Describe a visible sticker, seal or hologram/);
        assert.match(body.instructions, /Preserve concrete discrepancies/);
        if (fixture.kind === 'certificate') assert.match(body.instructions, /certificate-only section/);
        if (fixture.kind === 'item') assert.match(body.instructions, /only new visible characteristics/);
        assert.match(body.instructions, /If none is supplied, omit certificate details entirely/);
        assert.match(body.instructions, /Do not infer authenticity, provenance, condition, grade or value/);
        assert.equal(body.input[0].content[0].text, 'Seller notes:\n' + fixture.notes);
        assert.equal(body.input[0].content[1].type, 'input_image');
        assert.deepEqual(body.text.format.schema.required, ['title','description','category','attributes','tags','signature','fit','fit_reason']);
        return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
          title:'Test item',description:fixture.description,category:'Sports',attributes:{subject:'Guessed name'},tags:[],signature:{found:false,box:null},fit:'clear',fit_reason:null
        })}]}]});
      }
    });
    const response = await handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({notes: fixture.notes, photo_path:path, section_kind:fixture.kind})}));
    assert.equal(response.status, 200);
    const draft = await response.json();
    assert.equal(draft.description, fixture.expected);
    assert.equal(draft.attributes.subject, undefined);
    assert.deepEqual(Object.keys(draft), ['title','description','category','attributes','tags','signature','fit','fit_reason']);
  }
});

test('draft refresh reads the processed main image, additional views and certificate together and rejects foreign evidence', async () => {
  const id='11111111-1111-4111-8111-111111111111';
  const primary=id+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png';
  const certificate=id+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg';
  const extra=id+'/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg';
  const downloads=[];
  let calls=0;
  const handler=createHandler({
    env: ()=>'test',
    createClient:()=>({
      auth:{getUser:async()=>({data:{user:{id}}})},
      storage:{from:()=>({download:async path=>{
        downloads.push(path);
        const png=path.endsWith('.png');
        return {data:new Blob([new Uint8Array(png?[137,80,78,71]:[255,216,255,0])],{type:png?'image/png':'image/jpeg'})};
      }})},
      rpc:async()=>({error:null})
    }),
    fetcher:async (url,options)=>{
      calls++;
      const body=JSON.parse(options.body);
      const content=body.input[0].content;
      assert.match(body.instructions,/Recompose one cohesive description from all current photos and notes/);
      assert.match(content[0].image_url,/^data:image\/png;base64,/);
      assert.equal(content[1].text,'Evidence photo: additional item view');
      assert.equal(content[3].text,'Evidence photo: certificate/documentation');
      assert.equal(content.filter(c=>c.type==='input_image').length,3);
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
        title:'Baseball',description:'A baseball with visible stitching. A certificate is pictured, but its number is unreadable and its match to this item has not been verified.',category:'Sports',attributes:{},tags:[],signature:{found:false,box:null},fit:'clear',fit_reason:null
      })}]}]});
    }
  });
  const request=photos=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({photo_path:primary,evidence_photos:photos})});
  const result=await handler(request([{path:extra,kind:'item'},{path:certificate,kind:'certificate'}]));
  assert.equal(result.status,200);
  assert.equal((await result.json()).description,'A baseball with visible stitching. A certificate is pictured.');
  assert.deepEqual(downloads,[primary,extra,certificate]);
  assert.equal((await handler(request([{path:certificate.replace(id,'22222222-2222-4222-8222-222222222222'),kind:'certificate'}]))).status,403);
  assert.equal(calls,1);
});
