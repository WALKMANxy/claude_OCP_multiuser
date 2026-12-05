"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),a=require("solid-js"),$e=require("@opencode/plugin/gui"),jn=require("@opencode/plugin/rpc"),U={anyOf:[{type:"string"},{type:"null"}]},yn={anyOf:[{type:"number"},{type:"null"}]},rn={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:yn,resetLabel:U},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},wn={type:"string",enum:["auto","accept-edits","default","plan"]},Rn={type:"string",enum:["default","discovered","config","custom"]},Bn={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},Ke={type:"object",properties:{status:Bn,accountEmail:U,subscriptionType:U,credentialExpiresAt:U,checkedAt:yn,message:U},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Ue={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Rn,removable:{type:"boolean"},auth:Ke},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Tn={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},On={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Fn={type:"object",properties:{profileId:{type:"string"},status:On,auth:Ke,authUrl:U,commandHint:U,message:U},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},zt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Nn={type:"object",properties:{id:{type:"string"},kind:{type:"string",enum:["subagent","task"]},label:{type:"string"},description:{type:"string"},startedAt:{type:"number"},tools:{type:"number"},lastAction:{type:"string"},background:{type:"boolean"}},required:["id","kind","label","startedAt","tools"],additionalProperties:!1},an={type:"array",items:Nn},on={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},We={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:wn,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:U,autoCompactWindow:{type:"number"},lastError:U},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},Un={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Wn={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Hn={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:Un},activity:{type:"array",items:Wn},credentialExpiresAt:U,error:U},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Qn=jn.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Ue}},required:["profiles"],additionalProperties:!1}},getState:{input:zt,output:We},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:wn},required:["sessionID","profileId","mode"],additionalProperties:!1},output:We},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:We},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:We},resetSession:{input:zt,output:We},getActivity:{input:zt,output:{type:"object",properties:{items:an},required:["items"],additionalProperties:!1}},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:on},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:on},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Hn},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[rn,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Ue,profiles:{type:"array",items:Ue},auth:Ke},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Ue}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:Ke},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Fn},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Ue},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Tn,authUrl:U,commandHint:U,message:U},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:Ke},required:["profileId","auth"],additionalProperties:!1}},activityChanged:{schema:{type:"object",properties:{profileId:{type:"string"},sessionID:{type:"string"},items:an},required:["profileId","sessionID","items"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:rn},required:["profileId"],additionalProperties:!1}}}});var Gn=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),Kn=e.template("<div class=clm-loading-row><span>Loading settings..."),Vn=e.template("<div class=clm-loading-row><span>Couldn't load the settings: "),Lt=e.template("<div class=clm-switch-group>"),Yn=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),Jn=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),Xn=e.template("<div role=group class=clm-mode-grid>"),Zn=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat."),er=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),sn=e.template("<span class=clm-check-icon aria-hidden=true>"),ln=e.template("<button type=button class=clm-seg-btn><span>"),Et=e.template("<p class=clm-auth-sub>"),He=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),tr=e.template("<div class=clm-code-row>"),Qe=e.template("<div class=clm-auth-actions>"),nr=e.template("<div class=clm-auth-box>"),rr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),ir=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),ar=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),dt=e.template("<div class=clm-dlg-footer>"),cn=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),dn=e.template("<div class=clm-dlg>"),or=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),sr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),lr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),cr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),dr=e.template("<p class=clm-field-error>"),ur=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),pr=e.template('<p class="clm-field-hint clm-mono">'),mr=e.template("<div class=clm-profile-list>"),gr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),fr=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),un=e.template("<p class=clm-field-hint>"),hr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),pn=e.template("<span class=clm-chip>"),vr=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: on in this chat'),br=e.template("<div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Running now</span></div><div class=clm-activity-list>"),yr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),wr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Cr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),$r=e.template("<div class=clm-activity-row><div class=clm-activity-top><span class=clm-activity-label></span><span class=clm-activity-stats>"),Sr=e.template('<span class="clm-activity-action clm-mono">'),mn=e.template("<p class=clm-hint>"),xr=e.template("<div class=clm-usage-footer>"),kr=e.template("<span class=clm-usage-reset>"),_r=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Pr=e.template("<span>");const Ge=1e4,Ir=4e5,Dr=10080*60*1e3,Mr=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Ar=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),gn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},ut=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}];function qr(r){const w=Math.max(0,Math.floor(r/1e3));if(w<60)return`${w}s`;const x=Math.floor(w/60);return x<60?`${x}m ${w%60}s`:`${Math.floor(x/60)}h ${x%60}m`}function N(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const w=r.message;if(typeof w=="string"&&w.trim().length>0)return w}try{const w=JSON.stringify(r);return w===void 0?String(r):w}catch{return String(r)}}function zr(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function Lr(r){const w=/^claude(\d+)$/.exec(r);return w?`Claude ${w[1]}`:r==="claude"?"Claude":r}function fn(r){const x=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(x.length===0)return"";let f;return x[0]==="claude"?x.length===1?f="claude":x.length===2&&/^\d+$/.test(x[1])?f=`claude${x[1]}`:f=x.join("-"):x[0].startsWith("claude")?f=x.join("-"):f=`claude-${x.join("-")}`,f.slice(0,48).replace(/-+$/,"")}function hn(r,w,x){const f=r.trim();return f?f==="claude"||f==="claude-agent"?`ID "${f}" is reserved so the built-in Claude Agent remains untouched.`:w.some(z=>z.id===f)?`A Claude profile with ID "${f}" already exists.`:Ar.has(f)||x.has(f)?`ID "${f}" conflicts with a built-in OpenCode provider.`:f.length<2||f.length>48?"Profile ID must be between 2 and 48 characters.":Mr.test(f)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function vn(r,w,x){const f=r.trim()||"claude-custom",z=f.startsWith("claude")?`.${f}`:`.claude-${f}`;for(const ee of w){const W=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(ee.configDir);if(W&&W[1])return`${W[1]}${W[2]}${z}`}return x==="windows"?`~\\${z}`:`~/${z}`}function bn(r){const w=typeof r=="number"&&Number.isFinite(r)&&r>0?r:Ir;return w>=1e3?`${Math.round(w/1e3)}k`:String(w)}function Er(r){const w=r.trim().replace(/^resets\s+/i,"");if(!w)return"";let x="";try{x=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(x){const f=` (${x})`;if(w.toLowerCase().endsWith(f.toLowerCase()))return w.slice(0,-f.length).trim()}return w}function pt(r){const w=Er(r);return w?`resets ${w}`:""}const Ve=5;function jr(r){const w='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(r<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${w}</svg>`;if(r>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${w}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const x=2.375,f=2*Math.PI*x,z=(r/100*f).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${w}<circle cx="8" cy="8" r="${x}" fill="none" stroke="currentColor" stroke-width="${2*x}" stroke-dasharray="${z} ${f.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const Rr=Object.fromEntries(Array.from({length:100/Ve+1},(r,w)=>[`quota${w*Ve}`,jr(w*Ve)])),Br={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function Tr(r){return r>=90?"low":r>=75?"warn":"ok"}function Cn(r){const w=r.requests.toLocaleString("en-US"),x=r.sessions.toLocaleString("en-US"),f=r.sessions===1?"session":"sessions";return`${r.window}: ${w} req · ${x} ${f}`}function Or(r,w){if(!r)return null;const x=Date.parse(r);if(!Number.isFinite(x))return null;const f=x-w;if(f>Dr)return null;if(f<=0)return"Claude credentials expired. Sign in again to continue.";const z=Math.max(1,Math.ceil(f/6e4)),ee=Math.floor(z/1440),W=Math.ceil(z/60),he=ee>=1?`${ee} ${ee===1?"day":"days"}`:W>=1?`${W} ${W===1?"hour":"hours"}`:`${z}m`,Me=new Date(x).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${he} (${Me}).`}function Fr(r){if(r.error)return r.error;const w=r.buckets.map(x=>{const f=Math.max(0,Math.min(100,Math.round(x.remainingPercent))),z=pt(x.resetLabel);return`${x.label}: ${f}% left${z?` · ${z}`:""}`});return r.activity.length>0&&w.push(r.activity.map(Cn).join(" · ")),w.length>0?w.join(`
`):"No quota data available."}function Nr(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function Ur(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function Wr(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function jt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const Hr=`
.clm-pop {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px 4px 4px;
  box-sizing: border-box;
  color: var(--v2-text-text-base, #fafafa);
  font-family: var(--v2-font-family-sans, ui-sans-serif, system-ui, -apple-system, sans-serif);
  font-size: 13px;
  line-height: 18px;
  letter-spacing: -0.04px;
  font-variant-numeric: tabular-nums;
}

.clm-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-status-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.clm-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--v2-text-text-faint, #777777);
}
.clm-dot[data-state="connected"] { background: var(--v2-state-fg-success, #4ade80); }
.clm-dot[data-state="busy"] {
  background: var(--v2-state-fg-info, #60a5fa);
  animation: clm-pulse 1.5s ease-in-out infinite;
}
.clm-dot[data-state="warning"] { background: var(--v2-state-fg-warning, #f59e0b); }
.clm-dot[data-state="error"] { background: var(--v2-state-fg-danger, #f87171); }

@keyframes clm-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.42; }
}
:root[data-motion="reduce"] .clm-dot[data-state="busy"] { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .clm-dot[data-state="busy"] { animation: none; }
}

.clm-status-text {
  font-size: 12.5px;
  font-weight: 530;
  color: var(--v2-text-text-base, #fafafa);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clm-meta-chips {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.clm-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  color: var(--v2-text-text-muted, #aeaeae);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}

.clm-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 530;
  line-height: 16px;
  white-space: nowrap;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  color: var(--v2-text-text-muted, #aeaeae);
}
.clm-badge[data-tone="ok"] {
  border-color: var(--v2-state-border-success, rgba(74, 222, 128, 0.3));
  background: var(--v2-state-bg-success, rgba(20, 83, 45, 0.35));
  color: var(--v2-state-fg-success, #86efac);
}
.clm-badge[data-tone="warn"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.35));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-badge[data-tone="bad"] {
  border-color: var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.35));
  color: var(--v2-state-fg-danger, #fca5a5);
}

.clm-alert {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  font-size: 12px;
  line-height: 16px;
  word-break: break-word;
  border: 0.5px solid var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.35));
  color: var(--v2-state-fg-danger, #fca5a5);
}
.clm-alert[data-tone="warning"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.35));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-alert-icon {
  flex-shrink: 0;
  margin-top: 1px;
}
.clm-alert-body {
  min-width: 0;
  flex: 1;
}
.clm-alert-clamp {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.clm-auth-box {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 9px;
  border-radius: 7px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.12));
  background: var(--v2-background-bg-base, #161616);
  color: var(--v2-text-text-base, #fafafa);
  font-size: 12px;
  line-height: 16px;
}
.clm-auth-box[data-tone="warning"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.28));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-auth-box[data-tone="danger"] {
  border-color: var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.28));
  color: var(--v2-state-fg-danger, #fca5a5);
}
.clm-auth-box[data-tone="info"] {
  border-color: var(--v2-state-border-info, rgba(96, 165, 250, 0.3));
  background: var(--v2-state-bg-info, rgba(30, 58, 138, 0.25));
}

.clm-auth-head {
  display: flex;
  align-items: flex-start;
  gap: 7px;
}
.clm-auth-msg {
  min-width: 0;
  flex: 1;
  word-break: break-word;
}
.clm-auth-sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #b5b5b5);
}
.clm-auth-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.clm-code-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.clm-code-input {
  flex: 1;
  min-width: 0;
}
.clm-cmd-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 6px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
}
.clm-cmd-text {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-base, #fafafa);
  word-break: break-all;
  min-width: 0;
  flex: 1;
  user-select: all;
}

.clm-sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.clm-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.clm-sec-title {
  font-size: 11px;
  font-weight: 530;
  line-height: 15px;
  color: var(--v2-text-text-faint, #888888);
  user-select: none;
}

.clm-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.clm-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-block-size: 30px;
  padding: 5px 9px;
  border-radius: 6px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  background: var(--v2-background-bg-base, #161616);
  color: var(--v2-text-text-muted, #aeaeae);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 480;
  line-height: 16px;
  text-align: left;
  cursor: pointer;
  transition: background-color 100ms ease, border-color 100ms ease, color 100ms ease;
}
.clm-seg-btn:hover:not(:disabled, [aria-pressed="true"]) {
  background: var(--v2-overlay-simple-overlay-hover, rgba(255, 255, 255, 0.06));
  color: var(--v2-text-text-base, #fafafa);
}
.clm-seg-btn[aria-pressed="true"] {
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  border-color: var(--v2-border-border-strong, rgba(255, 255, 255, 0.2));
  color: var(--v2-text-text-base, #fafafa);
  font-weight: 540;
}
.clm-seg-btn[aria-pressed="true"] .clm-check-icon {
  color: var(--v2-state-fg-success, #4ade80);
}
.clm-seg-btn:focus-visible {
  outline: 2px solid var(--v2-border-border-focus, #3b82f6);
  outline-offset: 1px;
}
.clm-seg-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.clm-activity-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.clm-activity-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.clm-activity-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
}

.clm-activity-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clm-activity-stats {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  color: var(--v2-text-text-muted, #9a9a9a);
  font-size: 11.5px;
}

.clm-activity-action {
  padding-left: 22px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-muted, #9a9a9a);
}

.clm-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
}

.clm-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  padding-top: 8px;
  border-top: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-actions-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.clm-action-btn {
  width: 100%;
  min-width: 0;
  justify-content: center;
}

.clm-usage-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 9px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-usage-refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  background: transparent;
  color: var(--v2-text-text-muted, #aeaeae);
  font-family: inherit;
  font-size: 11px;
  line-height: 15px;
  cursor: pointer;
}
.clm-usage-refresh:hover:not(:disabled) {
  background: var(--v2-overlay-simple-overlay-hover, rgba(255, 255, 255, 0.06));
  color: var(--v2-text-text-base, #fafafa);
}
.clm-usage-refresh:focus-visible {
  outline: 2px solid var(--v2-border-border-focus, #3b82f6);
  outline-offset: 1px;
}
.clm-usage-refresh:disabled {
  opacity: 0.6;
  cursor: default;
}

.clm-usage-bucket {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.clm-usage-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
  font-size: 11.5px;
  line-height: 15px;
}

.clm-usage-label {
  color: var(--v2-text-text-muted, #aeaeae);
  min-width: 0;
}
.clm-usage-pct {
  font-weight: 560;
  color: var(--v2-text-text-base, #fafafa);
  margin-left: 5px;
  white-space: nowrap;
}
.clm-usage-reset {
  font-size: 11px;
  color: var(--v2-text-text-faint, #888888);
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clm-usage-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  overflow: hidden;
}

.clm-usage-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 160ms ease;
}
.clm-usage-fill[data-tone="ok"] { background: var(--v2-state-fg-success, #4ade80); }
.clm-usage-fill[data-tone="warn"] { background: var(--v2-state-fg-warning, #f59e0b); }
.clm-usage-fill[data-tone="low"] { background: var(--v2-state-fg-danger, #f87171); }

.clm-usage-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 10px;
  padding-top: 6px;
  border-top: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  font-size: 11px;
  line-height: 15px;
  color: var(--v2-text-text-faint, #888888);
}

.clm-dlg {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--v2-text-text-base, #fafafa);
  font-family: var(--v2-font-family-sans, ui-sans-serif, system-ui, -apple-system, sans-serif);
  font-size: 13px;
  line-height: 18px;
}

.clm-dlg-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
}

.clm-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.clm-field-label {
  font-size: 12px;
  font-weight: 540;
  color: var(--v2-text-text-base, #fafafa);
}

.clm-field-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.clm-field-grow {
  flex: 1;
  min-width: 0;
}

.clm-field-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
  word-break: break-word;
}

.clm-field-error {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-state-fg-danger, #fca5a5);
}

.clm-mono {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
}

.clm-switch-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-profile-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.clm-profile-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 11px;
  border-radius: 8px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
}
.clm-profile-card[data-active="true"] {
  border-color: var(--v2-border-border-strong, rgba(255, 255, 255, 0.24));
}

.clm-profile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.clm-profile-ident {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.clm-profile-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.clm-profile-name {
  font-size: 13px;
  font-weight: 560;
  color: var(--v2-text-text-base, #fafafa);
}

.clm-profile-dir-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.clm-profile-dir {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.clm-profile-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex-shrink: 0;
}

.clm-loading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 4px;
  color: var(--v2-text-text-muted, #aeaeae);
}
`,Qr=$e.Plugin.define({icons:Rr,setup(r){r.add($e.Style,Hr);const w=a.getOwner(),x=(t,n)=>a.runWithOwner(w,()=>r.dialogs.open(t,n)),f=()=>r.client.rpc(Qn),[z,ee]=a.createSignal(void 0);let W=null,he=0,Me=0;const Se=new Map,xe=new Set,Ae=new Set,qe=new Map,Ye=new Map,Je=new Map,Xe=new Map,ve=new Map,mt=new Map,gt=new Map,Ze=new Set,re=new Map,et=new Map,ft=new Map,ze=new Set,ke=new Set,be=new Map,tt=new Map,ye=new Map,le=new Map,V=(t,n)=>`${t}\0${n}`,Le=t=>{const n=(Ye.get(t)??0)+1;return Ye.set(t,n),n},ht=(t,n)=>{const s=V(t,n);let i=Se.get(s);return i||(i=a.createSignal(void 0),Se.set(s,i)),i},vt=t=>{let n=gt.get(t);return n||(n=a.createSignal(void 0),gt.set(t,n)),n},Rt=new Map,nt=new Set,bt=new Map,Bt=t=>{const n=(bt.get(t)??0)+1;return bt.set(t,n),n},rt=(t,n)=>{const s=V(t,n);let i=Rt.get(s);return i||(i=a.createSignal([]),Rt.set(s,i)),i},Tt=(t,n,s,i=!1)=>{const o=V(t,n);if(!t||!i&&nt.has(o))return;nt.add(o);const d=Bt(o);f().getActivity({sessionID:t,profileId:n},B(s)).then(p=>{!r.signal.aborted&&bt.get(o)===d&&rt(t,n)[1](p.items)}).catch(()=>{nt.delete(o)})},yt=t=>{let n=ve.get(t);return n||(n=a.createSignal(void 0),ve.set(t,n)),n},Ot=t=>{let n=mt.get(t);return n||(n=a.createSignal(!1),mt.set(t,n)),n},Ee=t=>{let n=et.get(t);return n||(n=a.createSignal(void 0),et.set(t,n)),n},wt=t=>{let n=ft.get(t);return n||(n=a.createSignal(!1),ft.set(t,n)),n},Y=t=>{let n=tt.get(t);return n||(n=a.createSignal(void 0),tt.set(t,n)),n},je=(t,n)=>{const[,s]=Ee(t);ze.add(t),be.delete(t),s(n)},it=t=>{for(const n of t)n.auth&&je(n.id,n.auth)},Ft=t=>{ze.delete(t),be.delete(t),et.get(t)?.[1](void 0),tt.get(t)?.[1](void 0),ve.get(t)?.[1](void 0),gt.get(t)?.[1](void 0),Ze.delete(t),le.get(t)?.dismiss(),le.delete(t);const n=`\0${t}`;for(const s of xe)s.endsWith(n)&&xe.delete(s);for(const s of Se.keys())s.endsWith(n)&&Se.get(s)?.[1](void 0)},B=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),ie=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},Ct=()=>{const t=new Set,n=[],s=r.sessions.current()?.server;s&&(t.add(s.id),n.push(s));for(const i of r.servers.list()){if(t.has(i))continue;const o=r.servers.get(i);o?.builtin&&(t.add(i),n.push(o))}if(n.length===0)for(const i of r.servers.list()){const o=r.servers.get(i);if(o){n.push(o);break}}return n},at=async t=>{const n=Ct(),s=r.sessions.current()?.location,i=[];t&&i.push({directory:t}),s&&s.directory!==t&&i.push(s),i.length===0&&i.push(void 0),await Promise.all(n.flatMap(o=>i.map(async d=>{try{o.data.location.provider.invalidate(d),o.data.location.model.invalidate(d),await Promise.all([o.data.location.provider.sync(d),o.data.location.model.sync(d)])}catch{}})))},we=(t,n=!1)=>{const s=a.untrack(z);if(!n&&s!==void 0)return Promise.resolve(s);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&W)return W;if(!n&&he>0&&Date.now()-he<Ge)return Promise.resolve(void 0);const i=++Me,o=f().listProfiles({},B(t)).then(d=>r.signal.aborted||i!==Me?a.untrack(z):(he=0,ee(d.profiles),it(d.profiles),d.profiles)).catch(()=>{i===Me&&(he=Date.now())}).finally(()=>{W===o&&(W=null)});return W=o,o},ot=t=>{if(!t)return!1;const n=z();return n===void 0?zr(t):n.some(s=>s.id===t)},$t=t=>z()?.find(n=>n.id===t),J=(t,n)=>{if(n?.profileName)return n.profileName;const s=$t(t);return s?.name?s.name:Lr(t)},Re=(t,n,s,i)=>{const o=V(t,n);if(i!==void 0){const p=Je.get(o)??0;if(i<p)return;Je.set(o,i)}else Je.set(o,Ye.get(o)??0);const[,d]=ht(t,n);xe.add(o),qe.delete(o),d(s)},st=(t,n,s,i=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const o=V(t,n);if(!i){if(xe.has(o)||Ae.has(o))return Promise.resolve();const m=qe.get(o);if(m!==void 0&&Date.now()-m<Ge)return Promise.resolve()}const d=Le(o);Ae.add(o);const p=f().getState({sessionID:t,profileId:n},B(s)).then(m=>{r.signal.aborted||Re(t,n,m,d)}).catch(()=>{qe.set(o,Date.now())}).finally(()=>{Ae.delete(o)});return Xe.set(o,p),p.finally(()=>{Xe.get(o)===p&&Xe.delete(o)}),p},_e=(t,n,s=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const i=t??"*";if(!s){if(t&&ze.has(t)||ke.has(i))return Promise.resolve(void 0);const o=be.get(i);if(o!==void 0&&Date.now()-o<Ge)return Promise.resolve(void 0)}return ke.add(i),t&&wt(t)[1](!0),f().getAuthStatus({...t?{profileId:t}:{},...s?{force:!0}:{}},B(n)).then(o=>{if(!r.signal.aborted){be.delete(i);for(const d of o.statuses)je(d.profileId,d.auth);return o}}).catch(()=>{be.set(i,Date.now())}).finally(()=>{ke.delete(i),t&&wt(t)[1](!1)})},$n=(t,n,s)=>{if(!t||!n)return;const i=V(t,n),o=!xe.has(i)&&!Ae.has(i)&&(()=>{const p=qe.get(i);return p===void 0||Date.now()-p>=Ge})(),d=!ze.has(n)&&!ke.has(n)&&!ke.has("*")&&(()=>{const p=be.get(n);return p===void 0||Date.now()-p>=Ge})();Ze.has(n)||(Ze.add(n),queueMicrotask(()=>{f().getLiveQuota({profileId:n},B(s)).then(p=>{const[m,l]=vt(n);p.live&&p.live.windows.length>0&&(!m()||p.live.at>m().at)&&l(p.live)}).catch(()=>Ze.delete(n))})),!(!o&&!d)&&queueMicrotask(()=>{a.untrack(()=>{we(s),o&&st(t,n,s,!1),d&&_e(n,s,!1)})})},Be=(t,n,s=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const i=re.get(t);if(i&&!s)return i;const[,o]=yt(t),[,d]=Ot(t);d(!0);const p=f().getUsage({profileId:t,force:s},B(n)).then(m=>{if(!r.signal.aborted)return re.get(t)===p&&o(m),m}).catch(m=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:N(m)};return re.get(t)===p&&o(l),l}).finally(()=>{re.get(t)===p&&(re.delete(t),d(!1))});return re.set(t,p),p},Nt=async(t,n)=>{const s=ie(),i=n??s?.directory,o=[_e(t,i,!0),we(i,!0),Be(t,i,!0)],d=new Set;s&&(d.add(s.sessionID),o.push(st(s.sessionID,t,i,!0)));const p=`\0${t}`;for(const m of Se.keys()){if(!m.endsWith(p))continue;const l=m.slice(0,-p.length);!l||d.has(l)||(d.add(l),o.push(st(l,t,i,!0)))}await Promise.all(o)},St=async(t,n)=>{const s=r.screen.current();if(!s)return!1;const i=()=>{const o=s.composer.model(),d=r.sessions.current()?.server??Ct()[0],p=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(p)??[]).filter(v=>v.providerID===t),D=[];o?.modelID&&l.some(v=>(v.modelID??v.id)===o.modelID)&&D.push(o.modelID);for(const v of l){const b=v.modelID??v.id;b&&!D.includes(b)&&D.push(b)}for(const v of["claude-opus-5-5","claude-sonnet-5-5"])D.includes(v)||D.push(v);for(const v of D)if(s.composer.setModel({providerID:t,modelID:v}))return!0;return!1};return i()?!0:(await at(n),i())},Ut=async(t,n)=>{const[s,i]=Y(t),o=a.untrack(s);o&&i({...o,cancelling:!0});try{await f().cancelLogin({profileId:t},B(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:N(d),variant:"error"})}finally{const d=a.untrack(s);d&&d.cancelling&&i({...d,cancelling:!1})}},Sn=async(t,n,s)=>{const i=n.trim();if(!i)return!1;const[o,d]=Y(t),p=a.untrack(o);p&&d({...p,submittingCode:!0});try{const m=await f().submitLoginCode({profileId:t,code:i},B(s));if(!m.submitted){const l=a.untrack(o);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return m.submitted}catch(m){const l=a.untrack(o);return l&&d({...l,submittingCode:!1,message:N(m)}),!1}finally{const m=a.untrack(o);m&&m.submittingCode&&d({...m,submittingCode:!1})}},xn=t=>{const[n,s]=Y(t),i=a.untrack(n);i&&!i.active&&s(void 0)},Te=(t,n,s)=>{if(r.signal.aborted)return Promise.resolve(void 0);const i=ye.get(t);if(i)return i;const o=J(t,void 0),[,d]=Y(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),le.get(t)?.dismiss();const p=r.toast.show({title:`Signing in to ${o}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{Ut(t,n)}}]});le.set(t,p);const m=f().loginProfile({profileId:t},B(n)).then(async l=>{if(!r.signal.aborted){if(je(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Nt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${J(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${J(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${J(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${J(l.profileId,void 0)} sign-in timed out`:`${J(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const D=N(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:D,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${o} sign-in failed`,description:D,variant:"error"})}).finally(()=>{ye.get(t)===m&&ye.delete(t),le.get(t)===p&&le.delete(t),p.dismiss()});return ye.set(t,m),m},Wt=[],Pe=f().events;Pe?.on&&Wt.push(Pe.on("profilesChanged",t=>{const n=t?.data;n&&(he=0,ee(n.profiles),it(n.profiles),n.reason==="removed"&&Ft(n.profileId),at(ie()?.directory))},{signal:r.signal}),Pe.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[s,i]=Y(n.profileId),o=a.untrack(s),d=Wr(n.phase),p=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?o?.authUrl??null:null);i({profileId:n.profileId,active:d,phase:n.phase,authUrl:p,commandHint:n.commandHint??(n.phase==="tty_required"?o?.commandHint??null:null),message:n.message,submittingCode:d?o?.submittingCode??!1:!1,cancelling:d?o?.cancelling??!1:!1}),n.phase==="authenticated"&&!ye.has(n.profileId)&&Nt(n.profileId,ie()?.directory)},{signal:r.signal}),Pe.on("authChanged",t=>{const n=t?.data;n&&(je(n.profileId,n.auth),n.auth.status==="authenticated"&&!ye.has(n.profileId)&&ve.get(n.profileId)?.[0]()?.error&&Be(n.profileId,ie()?.directory,!0))},{signal:r.signal}),Pe.on("activityChanged",t=>{const n=t?.data;if(!n?.sessionID||!n.profileId||!Array.isArray(n.items))return;const s=V(n.sessionID,n.profileId);nt.add(s),Bt(s),rt(n.sessionID,n.profileId)[1](n.items)},{signal:r.signal}),Pe.on("usageChanged",t=>{const n=t?.data?.profileId,s=t?.data?.live;if(n&&s&&s.windows.length>0){const[i,o]=vt(n);(!i()||s.at>=i().at)&&o(s)}!n||!ve.has(n)||re.has(n)||f().getUsage({profileId:n,cachedOnly:!0},B(ie()?.directory)).then(i=>{if(r.signal.aborted||i.error||i.buckets.length===0||re.has(n))return;const o=ve.get(n);!o||i.fetchedAt<(o[0]()?.fetchedAt??0)||o[1](i)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{we(),xt()});const[Oe,Ht]=a.createSignal(void 0);function xt(t){return f().getChatDefaults({},B(t)).then(n=>{r.signal.aborted||Ht(n)}).catch(()=>{})}function kn(t){const[n,s]=a.createSignal(void 0),[i,o]=a.createSignal(!1),[d,p]=a.createSignal(null),m=`clm-defaults-${Math.random().toString(36).slice(2,8)}`,l=()=>{p(null),f().getChatDefaults({},B(t.directory)).then(v=>{r.signal.aborted||s(v)}).catch(v=>{r.signal.aborted||p(N(v))})};l();const D=async v=>{if(!i()){o(!0);try{const b=await f().setChatDefaults(v,B(t.directory));r.signal.aborted||(s(b),Ht(b))}catch(b){r.toast.show({title:"Couldn't save the settings",description:N(b),variant:"error"})}finally{o(!1)}}};return(()=>{var v=Gn();return v.firstChild,e.insert(v,e.createComponent(a.Show,{get when(){return n()},get fallback(){return e.createComponent(a.Show,{get when(){return d()},get fallback(){return(()=>{var b=Kn(),S=b.firstChild;return e.insert(b,e.createComponent(r.ui.Loader,{size:"small"}),S),b})()},children:b=>(()=>{var S=Vn(),y=S.firstChild;return y.firstChild,e.insert(y,b,null),e.insert(S,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",onClick:l,children:"Retry"}),null),S})()})},children:b=>[(()=>{var S=Lt();return e.insert(S,e.createComponent(r.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return b().codeMode},onChange:y=>{D({codeMode:y})},get disabled(){return i()}})),S})(),Yn(),(()=>{var S=Jn(),y=S.firstChild;return e.setAttribute(y,"id",`${m}-mode`),S})(),(()=>{var S=Xn();return e.setAttribute(S,"aria-labelledby",`${m}-mode`),e.insert(S,e.createComponent(a.For,{each:ut,children:y=>(()=>{var h=ln(),c=h.firstChild;return h.$$click=()=>{D({mode:y.id})},e.insert(c,()=>y.label),e.insert(h,e.createComponent(a.Show,{get when(){return b().mode===y.id},get children(){var g=sn();return e.insert(g,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),g}}),null),e.effect(g=>{var C=b().mode===y.id,R=i(),M=y.detail;return C!==g.e&&e.setAttribute(h,"aria-pressed",g.e=C),R!==g.t&&(h.disabled=g.t=R),M!==g.a&&e.setAttribute(h,"title",g.a=M),g},{e:void 0,t:void 0,a:void 0}),h})()})),S})(),Zn(),(()=>{var S=Lt();return e.insert(S,e.createComponent(r.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return b().remember},onChange:y=>{D({remember:y})},get disabled(){return i()}})),S})(),er()]}),null),v})()}function kt(t){const[n,s]=a.createSignal(""),[i,o]=a.createSignal(null);let d;a.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const p=()=>Ee(t.profileId)[0](),m=()=>wt(t.profileId)[0](),l=()=>Y(t.profileId)[0](),D=()=>{const h=p()?.status;return h==="unauthenticated"||h==="expired"},v=()=>{const h=l();return h?.active||h&&(h.phase==="tty_required"||h.phase==="error"||h.phase==="timeout")?!0:D()||!!(t.showWhenHealthy&&p()?.status==="authenticated")},b=async(h,c)=>{try{await r.system.copy(h),o(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&i()===c&&o(null)},1800)}catch(g){r.toast.show({title:"Copy failed",description:N(g),variant:"error"})}},S=async()=>{const h=n().trim();if(!h)return;await Sn(t.profileId,h,t.directory)&&s("")},y=()=>{const h=l();return h?.active?"info":h?.phase==="error"||h?.phase==="timeout"?"danger":h?.phase==="tty_required"||D()?"warning":"neutral"};return e.createComponent(a.Show,{get when(){return v()},get children(){var h=nr();return e.insert(h,e.createComponent(a.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(a.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(a.Show,{get when(){return D()},get fallback(){return e.createComponent(a.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,R=C.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(R,(()=>{var M=e.memo(()=>!!p()?.accountEmail);return()=>M()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,R=C.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(R,()=>jt(l().phase)),e.insert(C,e.createComponent(a.Show,{get when(){return l()?.message},get children(){var M=Et();return e.insert(M,()=>l().message),M}}),null),c})(),(()=>{var c=Qe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Te(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>xn(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,R=C.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(C,e.createComponent(a.Show,{get when(){return l()?.message??p()?.message},children:M=>(()=>{var E=Et();return e.insert(E,M),E})()}),null),c})(),(()=>{var c=Qe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Te(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{_e(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,R=C.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(a.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var g=rr(),C=g.firstChild;return e.insert(C,c),e.insert(g,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="cmd"?"check-small":"copy"},onClick:()=>{b(c(),"cmd")},get children(){return i()==="cmd"?"Copied":"Copy"}}),null),g})()}),(()=>{var c=Qe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{_e(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Te(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,R=C.firstChild;return e.insert(g,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(R,()=>jt(l().phase)),e.insert(C,e.createComponent(a.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==jt(l().phase)},get children(){var M=Et();return e.insert(M,()=>l().message),M}}),null),c})(),e.createComponent(a.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var g=Qe();return e.insert(g,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(g,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="url"?"check-small":"copy"},onClick:()=>{b(c(),"url")},get children(){return i()==="url"?"Copied":"Copy"}}),null),g})()}),e.createComponent(a.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=tr();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:s,onSubmit:()=>{S()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{S()},children:"Submit"}),null),c}}),(()=>{var c=Qe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{Ut(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var g=y(),C=D()||l()?.phase==="error"?"alert":void 0;return g!==c.e&&e.setAttribute(h,"data-tone",c.e=g),C!==c.t&&e.setAttribute(h,"role",c.t=C),c},{e:void 0,t:void 0}),h}})}function _n(t,n){x(s=>{const[i,o]=a.createSignal(!1),[d,p]=a.createSignal(!1),[m,l]=a.createSignal(null),D=async()=>{if(!d()){l(null),p(!0);try{const v=await f().removeProfile({profileId:t.id,deleteConfigDir:i()},B(n));ee(v.profiles),it(v.profiles),Ft(v.removedId),await at(n),r.screen.current()?.composer.model()?.providerID===v.removedId&&v.profiles.length>0&&await St(v.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:v.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),s.close()}catch(v){l(N(v))}finally{p(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var v=dt();return e.insert(v,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return s.close},children:"Cancel"}),null),e.insert(v,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{D()},children:"Remove profile"}),null),v})()},get children(){var v=ar(),b=v.firstChild,S=b.nextSibling;return e.insert(b,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(S,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return i()},onChange:o,get disabled(){return d()}})),e.insert(v,e.createComponent(a.Show,{get when(){return i()},get children(){var y=ir(),h=y.firstChild,c=h.nextSibling,g=c.firstChild,C=g.nextSibling;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(C,()=>t.configDir),y}}),null),e.insert(v,e.createComponent(a.Show,{get when(){return m()},children:y=>(()=>{var h=cn(),c=h.firstChild,g=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(g,y),h})()}),null),v}})})}function _t(t){const s=ie()?.directory;we(s),x(i=>{const o=t?.trim()??"",[d,p]=a.createSignal(o),[m,l]=a.createSignal(o?fn(o):""),[D,v]=a.createSignal(!1),[b,S]=a.createSignal(""),[y,h]=a.createSignal(!0),[c,g]=a.createSignal(!0),[C,R]=a.createSignal(!1),[M,E]=a.createSignal(null),[F,ce]=a.createSignal(null),[j,K]=a.createSignal(!1),de=a.createMemo(()=>{const _=new Set,$=new Set((z()??[]).map(P=>P.id)),I=s?{directory:s}:r.sessions.current()?.location;for(const P of Ct()){const Q=P.data.location.provider.list(I)??[];for(const G of Q)$.has(G.id)||_.add(G.id)}return _}),ue=a.createMemo(()=>{const _=m().trim(),$=d().trim().length>0;return!_&&!$&&!D()?null:hn(_,z()??[],de())}),pe=a.createMemo(()=>{const _=b().trim();return _||vn(m(),z()??[],r.desktop?.os)}),me=()=>!C()&&d().trim().length>0&&hn(m(),z()??[],de())===null;a.createEffect(()=>{if(!j())return;const _=F();if(!_)return;const $=Y(_.id)[0]();$&&!$.active&&$.phase==="authenticated"&&(K(!1),i.close())});const Ie=_=>{p(_),E(null),D()||l(fn(_))},ae=_=>{v(!0),l(_.toLowerCase()),E(null)},De=async()=>{if(r.desktop)try{const $=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];$&&(S($),E(null))}catch(_){E(N(_))}},oe=async()=>{if(!me())return;const _=d().trim(),$=m().trim(),I=b().trim();E(null),R(!0);try{const P=await f().addProfile({name:_,id:$,...I?{configDir:I}:{}},B(s));ee(P.profiles),it(P.profiles),je(P.profile.id,P.auth),await at(s),c()&&await St(P.profile.id,s),r.toast.show({title:`Added ${P.profile.name}`,description:P.profile.configDir,variant:"success"}),y()&&P.auth.status!=="authenticated"?(ce(P.profile),K(!0),Te(P.profile.id,s)):i.close()}catch(P){E(N(P))}finally{R(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!F())()?`Sign in to ${F().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!F())()?`Profile "${F().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(a.Show,{get when(){return!F()},get fallback(){return(()=>{var _=dt();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return i.close},get children(){return(()=>{const $=F()?.id;return $&&Y($)[0]()?.active?"Skip for now":"Done"})()}})),_})()},get children(){var _=dt();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return C()},get onClick(){return i.close},children:"Cancel"}),null),e.insert(_,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return C()},get disabled(){return!me()},onClick:()=>{oe()},children:"Add profile"}),null),_}})},get children(){var _=dn();return e.insert(_,e.createComponent(a.Show,{get when(){return F()},get fallback(){return[(()=>{var $=or();return $.firstChild,e.insert($,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:Ie,onSubmit:()=>{oe()},get disabled(){return C()},autofocus:!0}),null),$})(),(()=>{var $=sr();return $.firstChild,e.insert($,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return m()},onInput:ae,onSubmit:()=>{oe()},get disabled(){return C()},get invalid(){return!!ue()}}),null),e.insert($,e.createComponent(a.Show,{get when(){return ue()},get fallback(){return cr()},children:I=>(()=>{var P=dr();return e.insert(P,I),P})()}),null),$})(),(()=>{var $=lr(),I=$.firstChild,P=I.nextSibling,Q=P.firstChild,G=P.nextSibling,lt=G.firstChild,Pt=lt.nextSibling;return e.insert(Q,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return vn(m(),z()??[],r.desktop?.os)},get value(){return b()},onInput:It=>{S(It),E(null)},get disabled(){return C()}})),e.insert(P,e.createComponent(a.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return C()},onClick:()=>{De()},children:"Browse"})}}),null),e.insert(Pt,pe),$})(),(()=>{var $=Lt();return e.insert($,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return y()},onChange:h,get disabled(){return C()}}),null),e.insert($,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:g,get disabled(){return C()}}),null),$})(),e.createComponent(a.Show,{get when(){return M()},children:$=>(()=>{var I=cn(),P=I.firstChild,Q=P.nextSibling;return e.insert(P,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(Q,$),I})()})]},children:$=>[(()=>{var I=ur(),P=I.firstChild,Q=P.firstChild,G=Q.nextSibling;return e.insert(Q,()=>$().name),e.insert(G,()=>$().id),I})(),(()=>{var I=pr();return e.insert(I,()=>$().configDir),I})(),e.createComponent(kt,{get profileId(){return $().id},directory:s,showWhenHealthy:!0})]})),_}})})}function Qt(){const n=ie()?.directory;x(s=>{const[i,o]=a.createSignal(!1),[d,p]=a.createSignal(null),m=async b=>{o(!0);try{await we(n,!0),await _e(void 0,n,b)}finally{o(!1)}};queueMicrotask(()=>{m(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,D=async b=>{if(!d()){p(b);try{await St(b,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},v=async b=>{if(r.desktop)try{await r.desktop.reveal(b)||r.toast.show({title:"Profile folder does not exist on disk yet",description:b,variant:"default"})}catch(S){r.toast.show({title:"Could not reveal folder",description:N(S),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var b=dt();return e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return i()},onClick:()=>{m(!0)},children:"Refresh"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{s.close(),_t()},children:"Add profile"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return s.close},children:"Done"}),null),b})()},get children(){var b=dn();return e.insert(b,e.createComponent(a.Show,{get when(){return z()!==void 0},get fallback(){return(()=>{var S=gr(),y=S.firstChild;return e.insert(S,e.createComponent(r.ui.Loader,{size:"small"}),y),S})()},get children(){return e.createComponent(a.Show,{get when(){return(z()??[]).length>0},get fallback(){return fr()},get children(){var S=mr();return e.insert(S,e.createComponent(a.For,{get each(){return(z()??[]).map(y=>y.id)},children:y=>{const h=()=>$t(y),c=()=>Ee(y)[0]()??h()?.auth,g=()=>Y(y)[0](),C=()=>Nr(c()?.status),R=()=>Ur(h()?.source),M=()=>l()===y,E=()=>h()?.source==="config",F=()=>E()||h()?.removable===!1,ce=()=>{const j=g();return j?j.active||j.phase==="tty_required"||j.phase==="error"||j.phase==="timeout":!1};return e.createComponent(a.Show,{get when(){return h()},children:j=>(()=>{var K=hr(),de=K.firstChild,ue=de.firstChild,pe=ue.firstChild,me=pe.firstChild,Ie=me.nextSibling,ae=Ie.nextSibling,De=ae.nextSibling,oe=pe.nextSibling,_=oe.firstChild,$=ue.nextSibling;return e.insert(me,()=>j().name),e.insert(Ie,()=>j().id),e.insert(ae,()=>C().label),e.insert(pe,e.createComponent(a.Show,{get when(){return R()},children:I=>(()=>{var P=pn();return e.insert(P,I),P})()}),De),e.insert(De,()=>bn(j().autoCompactWindow)),e.insert(ue,e.createComponent(a.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var I=un();return e.insert(I,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),I}}),oe),e.insert(_,()=>j().configDir),e.insert(oe,e.createComponent(a.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${j().name}`},size:"small",variant:"ghost-muted",onClick:()=>{v(j().configDir)}})}})}}),null),e.insert($,e.createComponent(r.ui.Button,{size:"small",get variant(){return M()?"neutral":"contrast"},get icon(){return M()?"check-small":void 0},get busy(){return d()===j().id},get disabled(){return M()||!r.screen.current()},onClick:()=>{D(j().id)},get children(){return M()?"In use":"Use"}}),null),e.insert($,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!g()?.active},onClick:()=>{Te(j().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert($,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return F()},onClick:()=>_n(j(),n),children:"Remove"}),null),e.insert(K,e.createComponent(a.Show,{get when(){return F()},get children(){var I=un();return e.insert(I,()=>E()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),I}}),null),e.insert(K,e.createComponent(a.Show,{get when(){return ce()},get children(){return e.createComponent(kt,{get profileId(){return j().id},directory:n})}}),null),e.effect(I=>{var P=M()?"true":"false",Q=C().tone,G=j().configDir;return P!==I.e&&e.setAttribute(K,"data-active",I.e=P),Q!==I.t&&e.setAttribute(ae,"data-tone",I.t=Q),G!==I.a&&e.setAttribute(_,"title",I.a=G),I},{e:void 0,t:void 0,a:void 0}),K})()})}})),S}})}}),null),e.insert(b,e.createComponent(kn,{directory:n}),null),b}})})}function Pn(t){const n=a.createUniqueId(),[s,i]=a.createSignal(null),[o,d]=a.createSignal(null),[p,m]=a.createSignal(!1),[l,D]=a.createSignal(null),[v,b]=a.createSignal(Date.now());let S=a.untrack(()=>{const u=t.screen.composer.model()?.providerID;return ot(u)?u:""});const y=()=>{const u=t.screen.composer.model()?.providerID;return ot(u)?(S=u,u):S},h=()=>t.session.id,c=()=>t.session.directory,g=()=>{const u=y();return u?rt(h(),u)[0]():[]},[C,R]=a.createSignal(Date.now());a.createEffect(()=>{const u=y(),L=h(),T=c();u&&a.untrack(()=>Tt(L,u,T,!0))});const M=a.createMemo(()=>g().length>0);a.createEffect(()=>{if(!M())return;R(Date.now());const u=setInterval(()=>R(Date.now()),1e3);a.onCleanup(()=>clearInterval(u))});const E=()=>{const u=y();return u?ht(h(),u)[0]():void 0},F=()=>{const u=y();return u?yt(u)[0]():void 0},ce=()=>{const u=y();return u?Ot(u)[0]():!1},j=()=>{const u=y();return u?Ee(u)[0]():void 0},K=()=>{const u=y();return u?Y(u)[0]():void 0};a.createEffect(()=>{const u=h(),L=y(),T=c();L&&a.untrack(()=>{we(T),st(u,L,T,!0),_e(L,T,!1),Be(L,T,!1).then(()=>{r.signal.aborted||b(Date.now())})})});const de=()=>E()?.mode??Oe()?.mode??"auto",ue=()=>ut.find(u=>u.id===de())??ut[1],pe=()=>{const u=y();return u?$t(u):void 0},me=()=>{const u=y();return u?J(u,E()):"Claude"},Ie=()=>bn(E()?.autoCompactWindow??pe()?.autoCompactWindow),ae=()=>{const u=j()?.status;return u==="unauthenticated"||u==="expired"},De=()=>{const u=E();return u?.busy?"busy":K()?.active||ae()?"warning":u?.lastError?"error":u?.connected?"connected":"idle"},oe=()=>{const u=E();return u?.busy?"Running":K()?.active?"Signing in":ae()?"Sign in required":u?.lastError?"Error":u?.connected?"Connected":"Standby"},_=()=>{const u=pe()?.configDir,L=j()?.accountEmail;return`${me()} — ${oe()}${L?` · ${L}`:""}${u?` (${u})`:""}`},$=()=>l()??E()?.lastError??null,I=()=>ae()||K()?.active?null:Or(F()?.credentialExpiresAt??j()?.credentialExpiresAt,v()),P=async u=>{const L=y();if(!L||s()!==null||de()===u)return;const T=h(),te=c();D(null),i(u);const Ce=V(T,L),X=Le(Ce);try{const ne=await f().setMode({sessionID:T,profileId:L,mode:u},B(te));Re(T,L,ne,X),Oe()?.remember&&xt(te)}catch(ne){D(N(ne))}finally{i(null)}},Q=()=>E()?.chrome??!1,G=()=>E()?.codeModeEnabled??Oe()?.codeMode??!0,lt=()=>E()?.relayedToolCount??0,Pt=async u=>{const L=y();if(!L||o()!==null||G()===u)return;const T=h(),te=c();D(null),d(u);const Ce=V(T,L),X=Le(Ce);try{const ne=await f().setCodeMode({sessionID:T,profileId:L,enabled:u},B(te));Re(T,L,ne,X),Oe()?.remember&&xt(te)}catch(ne){D(N(ne))}finally{d(null)}},It=async()=>{const u=y();if(!u||p())return;const L=h(),T=c();D(null),m(!0);const te=V(L,u),Ce=Le(te);try{const X=await f().resetSession({sessionID:L,profileId:u},B(T));Re(L,u,X,Ce),r.toast.show({title:`${J(u,X)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(X){D(N(X))}finally{m(!1)}},Dn=()=>{const u=y();!u||ce()||Be(u,c(),!0).then(()=>{r.signal.aborted||b(Date.now())})},Kt=`${n}-mode`,Vt=`${n}-mode-hint`,Mn=`${n}-codemode-hint`;return(()=>{var u=yr(),L=u.firstChild,T=L.firstChild,te=T.firstChild,Ce=te.nextSibling,X=T.nextSibling,ne=X.firstChild,Fe=L.nextSibling,Yt=Fe.firstChild,An=Yt.firstChild,Dt=Yt.nextSibling,Jt=Dt.nextSibling,Mt=Fe.nextSibling,Xt=Mt.firstChild,qn=Xt.nextSibling,At=Mt.nextSibling,Zt=At.firstChild,zn=Zt.firstChild,ct=zn.nextSibling,Ln=ct.firstChild,En=Zt.nextSibling,en=At.nextSibling,qt=en.firstChild;return e.insert(Ce,me),e.insert(X,e.createComponent(a.Show,{get when(){return j()?.subscriptionType},children:k=>(()=>{var A=pn();return e.insert(A,k),A})()}),ne),e.insert(ne,Ie),e.insert(u,e.createComponent(a.Show,{get when(){return y()},children:k=>e.createComponent(kt,{get profileId(){return k()},get directory(){return c()}})}),Fe),e.insert(u,e.createComponent(a.Show,{get when(){return $()},children:k=>(()=>{var A=wr(),O=A.firstChild,q=O.nextSibling;return e.insert(O,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(q,k),e.effect(()=>e.setAttribute(A,"title",k())),A})()}),Fe),e.insert(u,e.createComponent(a.Show,{get when(){return I()},children:k=>(()=>{var A=Cr(),O=A.firstChild,q=O.nextSibling;return e.insert(O,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(q,k),e.effect(()=>e.setAttribute(A,"title",k())),A})()}),Fe),e.setAttribute(An,"id",Kt),e.setAttribute(Dt,"aria-labelledby",Kt),e.insert(Dt,e.createComponent(a.For,{each:ut,children:k=>{const A=()=>de()===k.id,O=()=>s()===k.id;return(()=>{var q=ln(),ge=q.firstChild;return q.$$click=()=>{P(k.id)},e.setAttribute(q,"aria-describedby",Vt),e.insert(ge,()=>k.label),e.insert(q,e.createComponent(a.Show,{get when(){return!O()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(a.Show,{get when(){return A()},get children(){var H=sn();return e.insert(H,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),H}})}}),null),e.effect(H=>{var Z=A(),fe=s()!==null;return Z!==H.e&&e.setAttribute(q,"aria-pressed",H.e=Z),fe!==H.t&&(q.disabled=H.t=fe),H},{e:void 0,t:void 0}),q})()}})),e.setAttribute(Jt,"id",Vt),e.insert(Jt,()=>ue().detail),e.insert(Xt,e.createComponent(r.ui.Switch,{get label(){return e.memo(()=>!!(lt()>0&&G()))()?`OpenCode tools (${lt()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return G()},onChange:k=>{Pt(k)},get disabled(){return o()!==null}})),e.setAttribute(qn,"id",Mn),e.insert(Mt,e.createComponent(a.Show,{get when(){return Q()},get children(){var k=vr(),A=k.firstChild;return e.insert(k,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"}),A),k}}),null),e.insert(u,e.createComponent(a.Show,{get when(){return g().length>0},get children(){var k=br(),A=k.firstChild,O=A.nextSibling;return e.insert(O,e.createComponent(a.For,{get each(){return g()},children:q=>(()=>{var ge=$r(),H=ge.firstChild,Z=H.firstChild,fe=Z.nextSibling;return e.insert(H,e.createComponent(r.ui.Loader,{size:"small"}),Z),e.insert(Z,(()=>{var se=e.memo(()=>q.kind==="task");return()=>se()?q.description??"Background task":q.label})()),e.insert(fe,()=>qr(C()-q.startedAt),null),e.insert(fe,(()=>{var se=e.memo(()=>q.tools>0);return()=>se()?` · ${q.tools} ${q.tools===1?"tool":"tools"}`:""})(),null),e.insert(ge,e.createComponent(a.Show,{get when(){return q.lastAction},children:se=>(()=>{var Ne=Sr();return e.insert(Ne,se),e.effect(()=>e.setAttribute(Ne,"title",se())),Ne})()}),null),e.effect(()=>e.setAttribute(Z,"title",q.description??q.label)),ge})()})),k}}),At),ct.$$click=Dn,e.insert(ct,e.createComponent(a.Show,{get when(){return ce()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),Ln),e.insert(En,e.createComponent(a.Show,{get when(){return F()},get fallback(){return(()=>{var k=mn();return e.insert(k,()=>ce()?"Loading quota...":"Click Refresh to load quota."),k})()},children:k=>e.createComponent(a.Show,{get when(){return e.memo(()=>!k().error)()&&k().buckets.length>0},get fallback(){return(()=>{var A=mn();return e.insert(A,()=>k().error??"No quota data available."),A})()},get children(){return[e.createComponent(a.For,{get each(){return k().buckets},children:A=>{const O=Math.max(0,Math.min(100,Math.round(A.usedPercent))),q=Tr(O),ge=pt(A.resetLabel);return(()=>{var H=_r(),Z=H.firstChild,fe=Z.firstChild,se=fe.firstChild,Ne=Z.nextSibling,tn=Ne.firstChild;return e.insert(fe,()=>A.label,se),e.insert(se,`${O}% used`),e.insert(Z,e.createComponent(a.Show,{when:ge,get children(){var nn=kr();return e.insert(nn,ge),nn}}),null),e.setAttribute(tn,"data-tone",q),e.setStyleProperty(tn,"width",`${O}%`),H})()}}),e.createComponent(a.Show,{get when(){return k().activity.length>0},get children(){var A=xr();return e.insert(A,e.createComponent(a.For,{get each(){return k().activity},children:O=>(()=>{var q=Pr();return e.insert(q,()=>Cn(O)),q})()})),A}})]}})})),e.insert(en,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{It()},children:"Reset session"}),qt),e.insert(qt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),_t()},children:"Add profile"}),null),e.insert(qt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),Qt()},children:"Manage"}),null),e.effect(k=>{var A=_(),O=De(),q=ce();return A!==k.e&&e.setAttribute(L,"title",k.e=A),O!==k.t&&e.setAttribute(te,"data-state",k.t=O),q!==k.a&&(ct.disabled=k.a=q),k},{e:void 0,t:void 0,a:void 0}),u})()}const In=t=>{const[n]=a.untrack(()=>vt(t)),[s]=a.untrack(()=>yt(t)),i=n(),o=s(),d=!!(i&&i.windows.length>0);if(o&&!o.error&&o.buckets.length>0&&(!d||o.fetchedAt>=i.at))return{percent:Math.max(...o.buckets.map(p=>p.usedPercent)),lines:o.buckets.map(p=>{const m=pt(p.resetLabel);return`${p.label}: ${Math.round(p.usedPercent)}% used${m?`, ${m}`:""}`})};if(i&&i.windows.length>0)return{percent:Math.max(...i.windows.map(p=>p.usedPercent)),lines:i.windows.map(p=>{const m=Br[p.name]??p.name.replace(/_/g," "),l=p.resetLabel?pt(p.resetLabel):"";return`${m}: ${p.usedPercent}% used${l?`, ${l}`:""}`})}};r.add($e.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!ot(n))return;const s=t.session.id,i=t.session.directory,[o]=a.untrack(()=>ht(s,n)),[d]=a.untrack(()=>Ee(n)),[p]=a.untrack(()=>Y(n));$n(s,n,i);const m=o(),l=d(),D=p(),v=m?.mode??Oe()?.mode??"auto",b=J(n,m),S=l?.status==="unauthenticated"||l?.status==="expired",[y]=a.untrack(()=>rt(s,n));a.untrack(()=>Tt(s,n,i));const h=y().length,c=h>0?`${h} ${h===1?"agent":"agents"} · ${gn[v]}`:gn[v];let g,C="Standby";m?.busy?(g="success",C="Running"):D?.active?(g="warning",C="Signing in..."):S?(g="warning",C="Sign in required"):m?.lastError?(g="danger",C="Error"):m?.connected&&(g="success",C="Connected");const R=`${b} — ${C}`,M=In(n);if(!M)return{icon:"brain",label:c,title:R,tone:g};const E=Math.min(100,Math.max(0,Math.round(M.percent/Ve)*Ve)),F=M.percent>=90?"danger":M.percent>=75?"warning":void 0;return{icon:r.icons[`quota${E}`]??"brain",label:M.percent>=75?`${Math.round(M.percent)}% · ${c}`:c,title:`${R}
${M.lines.join(`
`)}`,tone:F??g}},menu:t=>Pn(t)});const Gt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(ot(n))return n;const s=await we(t)??z()??[];if(s.length!==0)return s.length===1?s[0].id:a.runWithOwner(w,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:s.map(i=>({title:i.name,description:i.configDir,value:i.id}))}))};return r.add($e.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";_t(n||void 0)}})),r.add($e.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{Qt()}})),r.add($e.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=ie();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await Gt(t.directory);if(!n)return;const s=V(t.sessionID,n),i=Le(s);try{const o=await f().resetSession({sessionID:t.sessionID,profileId:n},B(t.directory));Re(t.sessionID,n,o,i),r.toast.show({title:`${J(n,o)} session reset`,variant:"success"})}catch(o){r.toast.show({title:"Failed to reset Claude session",description:N(o),variant:"error"})}}})),r.add($e.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=ie(),n=await Gt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const s=J(n,void 0),i=r.toast.show({title:`Fetching ${s} quota...`,variant:"loading",persistent:!0});try{const o=await Be(n,t?.directory,!0);if(!o||r.signal.aborted)return;r.toast.show({title:o.error?`${s} quota error`:`${s} Quota & Resets`,description:Fr(o),variant:o.error?"error":"default",duration:1e4})}catch(o){r.toast.show({title:`${s} quota error`,description:N(o),variant:"error"})}finally{i.dismiss()}}})),()=>{for(const t of Wt)try{t()}catch{}for(const t of le.values())try{t.dismiss()}catch{}le.clear(),ye.clear(),Se.clear(),xe.clear(),Ae.clear(),qe.clear(),Ye.clear(),Je.clear(),Xe.clear(),ve.clear(),mt.clear(),re.clear(),et.clear(),ft.clear(),ze.clear(),ke.clear(),be.clear(),tt.clear()}}});e.delegateEvents(["click"]);exports.default=Qr;
