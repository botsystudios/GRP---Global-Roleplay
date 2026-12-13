import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const CLIENT = Deno.env.get("ROBLOX_CLIENT_ID") ?? "";
const SECRET = Deno.env.get("ROBLOX_CLIENT_SECRET") ?? "";
const REDIRECT = Deno.env.get("ROBLOX_REDIRECT_URI") ?? "";
const PAGE = Deno.env.get("GRP_PLAYER_PAGE_URL") ?? "https://botsystudios.github.io/GRP---Global-Roleplay/player.html";
const ORIGIN = "https://botsystudios.github.io";
const HEADERS = {"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};
const reply = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:HEADERS});
async function db(path:string,init:RequestInit={}) {
  return fetch(SB_URL + "/rest/v1/" + path,{...init,headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json",...(init.headers||{})}});
}
function base64url(bytes:Uint8Array) { let s=""; for(const b of bytes)s+=String.fromCharCode(b); return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
async function digest(s:string) { return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))); }
async function currentDiscordUser(req:Request) {
  const auth=req.headers.get("authorization")??"";
  if(!auth.startsWith("Bearer ")||!ANON)return null;
  const r=await fetch(SB_URL+"/auth/v1/user",{headers:{apikey:ANON,Authorization:auth}});
  if(!r.ok)return null;
  const u=await r.json();
  const providers=u?.app_metadata?.providers??[];
  const valid=u?.app_metadata?.provider==="discord"||(Array.isArray(providers)&&providers.includes("discord"));
  return u?.id&&valid?u:null;
}
async function ensurePlayer(uid:string) {
  await db("grp_players?on_conflict=user_id",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({user_id:uid})});
  const r=await db("grp_players?user_id=eq."+encodeURIComponent(uid)+"&select=id,grp_id,roblox_user_id,roblox_username,roblox_display_name,roblox_profile_url,roblox_verified_at,created_at");
  if(!r.ok)throw new Error("Could not load your GRP profile.");
  const rows=await r.json(); if(!rows[0])throw new Error("Could not create your GRP profile."); return rows[0];
}
const goBack=(status:string)=>Response.redirect(PAGE+"?roblox="+encodeURIComponent(status),303);
async function robloxCallback(url:URL) {
  const code=url.searchParams.get("code")??"",state=url.searchParams.get("state")??"";
  if(url.searchParams.has("error"))return goBack("cancelled");
  if(!code||!state)return goBack("invalid_callback");
  const stateHash=await digest(state);
  const q=await db("grp_player_oauth_states?state_hash=eq."+encodeURIComponent(stateHash)+"&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&select=id,user_id,code_verifier");
  if(!q.ok)return goBack("state_check_failed");
  const saved=(await q.json())[0]; if(!saved)return goBack("expired");
  await db("grp_player_oauth_states?id=eq."+encodeURIComponent(saved.id),{method:"DELETE"});
  if(!CLIENT||!SECRET||!REDIRECT)return goBack("configuration_missing");
  const form=new URLSearchParams({grant_type:"authorization_code",code,code_verifier:saved.code_verifier,client_id:CLIENT,client_secret:SECRET,redirect_uri:REDIRECT});
  const tokenResponse=await fetch("https://apis.roblox.com/oauth/v1/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form});
  if(!tokenResponse.ok)return goBack("token_exchange_failed");
  const token=await tokenResponse.json();
  const infoResponse=await fetch("https://apis.roblox.com/oauth/v1/userinfo",{headers:{Authorization:"Bearer "+token.access_token}});
  if(!infoResponse.ok)return goBack("identity_lookup_failed");
  const info=await infoResponse.json();
  const robloxId=String(info.sub??""),username=String(info.preferred_username??"");
  if(!/^\d{1,30}$/.test(robloxId)||!username)return goBack("invalid_identity");
  const display=String(info.name??info.nickname??username);
  const profile=typeof info.profile==="string"&&info.profile.startsWith("https://www.roblox.com/")?info.profile:"https://www.roblox.com/users/"+encodeURIComponent(robloxId)+"/profile";
  const savedProfile=await db("grp_players?user_id=eq."+encodeURIComponent(saved.user_id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({roblox_user_id:robloxId,roblox_username:username,roblox_display_name:display,roblox_profile_url:profile,roblox_verified_at:new Date().toISOString(),updated_at:new Date().toISOString()})});
  if(savedProfile.status===409)return goBack("already_linked");
  if(!savedProfile.ok)return goBack("save_failed");
  return goBack("linked");
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin");
  if(req.method==="OPTIONS"){if(origin&&origin!==ORIGIN)return new Response("Origin not allowed",{status:403});return new Response("ok",{headers:HEADERS});}
  const url=new URL(req.url);
  if(req.method==="GET"&&url.searchParams.get("action")==="roblox_callback")return await robloxCallback(url);
  if(origin&&origin!==ORIGIN)return reply({error:"Origin not allowed."},403);
  if(req.method!=="POST")return reply({error:"Method not allowed."},405);
  const user=await currentDiscordUser(req);
  if(!user)return reply({error:"Sign in with Discord before using the GRP Player Portal."},401);
  let body:Record<string,unknown>; try{body=await req.json();}catch{return reply({error:"Invalid JSON."},400);}
  const action=typeof body.action==="string"?body.action:"profile";
  try{
    const player=await ensurePlayer(user.id);
    if(action==="profile"){
      const r=await db("grp_submissions?user_id=eq."+encodeURIComponent(user.id)+"&select=id,submission_type,status,public_reference,created_at,updated_at&order=created_at.desc&limit=50");
      if(!r.ok)return reply({error:"Could not load your report history."},500);
      return reply({success:true,player,reports:await r.json(),discord:{username:user.user_metadata?.full_name??user.user_metadata?.name??"Discord member",avatar_url:user.user_metadata?.avatar_url??null}});
    }
    if(action==="roblox_start"){
      if(!CLIENT||!SECRET||!REDIRECT)return reply({error:"Roblox verification has not been configured by the GRP project owner yet."},503);
      const a=new Uint8Array(32),v=new Uint8Array(48);crypto.getRandomValues(a);crypto.getRandomValues(v);
      const state=base64url(a),verifier=base64url(v),challenge=await digest(verifier),stateHash=await digest(state);
      const save=await db("grp_player_oauth_states",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({user_id:user.id,state_hash:stateHash,code_verifier:verifier,expires_at:new Date(Date.now()+600000).toISOString()})});
      if(!save.ok)return reply({error:"Could not start Roblox verification."},500);
      const authorize=new URL("https://apis.roblox.com/oauth/v1/authorize");
      authorize.search=new URLSearchParams({client_id:CLIENT,redirect_uri:REDIRECT,response_type:"code",scope:"openid profile",state,code_challenge:challenge,code_challenge_method:"S256"}).toString();
      return reply({success:true,authorize_url:authorize.toString()});
    }
    return reply({error:"Unknown action."},400);
  }catch(e){return reply({error:e instanceof Error?e.message:"Player service failed."},500);}
});
