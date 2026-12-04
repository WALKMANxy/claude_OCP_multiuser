"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),a=require("solid-js"),le=require("@opencode/plugin/gui"),ur=require("@opencode/plugin/rpc"),G={anyOf:[{type:"string"},{type:"null"}]},pr={anyOf:[{type:"number"},{type:"null"}]},Yt={type:"string",enum:["auto","accept-edits","default","plan"]},mr={type:"string",enum:["default","discovered","config","custom"]},gr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},We={type:"object",properties:{status:gr,accountEmail:G,subscriptionType:G,credentialExpiresAt:G,checkedAt:pr,message:G},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Fe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:mr,removable:{type:"boolean"},auth:We},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},fr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},hr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},vr={type:"object",properties:{profileId:{type:"string"},status:hr,auth:We,authUrl:G,commandHint:G,message:G},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Tt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},nt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:Yt,chrome:{type:"boolean"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:G,autoCompactWindow:{type:"number"},lastError:G},required:["sessionID","profileId","profileName","mode","chrome","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},br={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},yr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},wr={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:br},activity:{type:"array",items:yr},credentialExpiresAt:G,error:G},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Cr=ur.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Fe}},required:["profiles"],additionalProperties:!1}},getState:{input:Tt,output:nt},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:Yt},required:["sessionID","profileId","mode"],additionalProperties:!1},output:nt},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:nt},resetSession:{input:Tt,output:nt},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:wr},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Fe,profiles:{type:"array",items:Fe},auth:We},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Fe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:vr},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Fe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:fr,authUrl:G,commandHint:G,message:G},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1}}}});var bt=e.template("<p class=clm-auth-sub>"),Ne=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Sr=e.template("<div class=clm-code-row>"),Oe=e.template("<div class=clm-auth-actions>"),$r=e.template("<div class=clm-auth-box>"),xr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),kr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),_r=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),it=e.template("<div class=clm-dlg-footer>"),Ft=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Nt=e.template("<div class=clm-dlg>"),Ir=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Pr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Dr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Ar=e.template("<div class=clm-switch-group>"),Mr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),zr=e.template("<p class=clm-field-error>"),qr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Lr=e.template('<p class="clm-field-hint clm-mono">'),Er=e.template("<div class=clm-profile-list>"),Rr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),jr=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),Ot=e.template("<p class=clm-field-hint>"),Br=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),Ut=e.template("<span class=clm-chip>"),Tr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Claude in Chrome</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Fr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Nr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Wt=e.template("<span class=clm-check-icon aria-hidden=true>"),Ht=e.template("<button type=button class=clm-seg-btn><span>"),Gt=e.template("<p class=clm-hint>"),Or=e.template("<div class=clm-usage-footer>"),Ur=e.template("<span class=clm-usage-reset>"),Wr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Hr=e.template("<span>");const Ue=1e4,Gr=4e5,Kr=10080*60*1e3,Vr=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Qr=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),Jr={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},yt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],Yr=[{enabled:!1,label:"Off"},{enabled:!0,label:"On"}];function U(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const w=r.message;if(typeof w=="string"&&w.trim().length>0)return w}try{const w=JSON.stringify(r);return w===void 0?String(r):w}catch{return String(r)}}function Xr(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function Zr(r){const w=/^claude(\d+)$/.exec(r);return w?`Claude ${w[1]}`:r==="claude"?"Claude":r}function Kt(r){const I=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(I.length===0)return"";let m;return I[0]==="claude"?I.length===1?m="claude":I.length===2&&/^\d+$/.test(I[1])?m=`claude${I[1]}`:m=I.join("-"):I[0].startsWith("claude")?m=I.join("-"):m=`claude-${I.join("-")}`,m.slice(0,48).replace(/-+$/,"")}function Vt(r,w,I){const m=r.trim();return m?m==="claude"||m==="claude-agent"?`ID "${m}" is reserved so the built-in Claude Agent remains untouched.`:w.some(M=>M.id===m)?`A Claude profile with ID "${m}" already exists.`:Qr.has(m)||I.has(m)?`ID "${m}" conflicts with a built-in OpenCode provider.`:m.length<2||m.length>48?"Profile ID must be between 2 and 48 characters.":Vr.test(m)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function Qt(r,w,I){const m=r.trim()||"claude-custom",M=m.startsWith("claude")?`.${m}`:`.claude-${m}`;for(const X of w){const W=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(W&&W[1])return`${W[1]}${W[2]}${M}`}return I==="windows"?`~\\${M}`:`~/${M}`}function Jt(r){const w=typeof r=="number"&&Number.isFinite(r)&&r>0?r:Gr;return w>=1e3?`${Math.round(w/1e3)}k`:String(w)}function en(r){const w=r.trim().replace(/^resets\s+/i,"");if(!w)return"";let I="";try{I=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(I){const m=` (${I})`;if(w.toLowerCase().endsWith(m.toLowerCase()))return w.slice(0,-m.length).trim()}return w}function Xt(r){const w=en(r);return w?`resets ${w}`:""}function tn(r){return r<=15?"low":r<=40?"warn":"ok"}function Zt(r){const w=r.requests.toLocaleString("en-US"),I=r.sessions.toLocaleString("en-US"),m=r.sessions===1?"session":"sessions";return`${r.window}: ${w} req · ${I} ${m}`}function rn(r,w){if(!r)return null;const I=Date.parse(r);if(!Number.isFinite(I))return null;const m=I-w;if(m>Kr)return null;if(m<=0)return"Claude credentials expired. Sign in again to continue.";const M=Math.max(1,Math.ceil(m/6e4)),X=Math.floor(M/1440),W=Math.ceil(M/60),ce=X>=1?`${X} ${X===1?"day":"days"}`:W>=1?`${W} ${W===1?"hour":"hours"}`:`${M}m`,Ae=new Date(I).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${ce} (${Ae}).`}function nn(r){if(r.error)return r.error;const w=r.buckets.map(I=>{const m=Math.max(0,Math.min(100,Math.round(I.remainingPercent))),M=Xt(I.resetLabel);return`${I.label}: ${m}% left${M?` · ${M}`:""}`});return r.activity.length>0&&w.push(r.activity.map(Zt).join(" · ")),w.length>0?w.join(`
`):"No quota data available."}function an(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function on(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function sn(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function wt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const ln=`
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
`,cn=le.Plugin.define({setup(r){r.add(le.Style,ln);const w=a.getOwner(),I=(t,n)=>a.runWithOwner(w,()=>r.dialogs.open(t,n)),m=()=>r.client.rpc(Cr),[M,X]=a.createSignal(void 0);let W=null,ce=0,Ae=0;const be=new Map,ye=new Set,Me=new Set,ze=new Map,He=new Map,Ge=new Map,Ke=new Map,we=new Map,at=new Map,de=new Map,Ve=new Map,ot=new Map,qe=new Set,Ce=new Set,ue=new Map,Qe=new Map,pe=new Map,ae=new Map,re=(t,n)=>`${t}\0${n}`,Se=t=>{const n=(He.get(t)??0)+1;return He.set(t,n),n},st=(t,n)=>{const o=re(t,n);let s=be.get(o);return s||(s=a.createSignal(void 0),be.set(o,s)),s},Ct=t=>{let n=we.get(t);return n||(n=a.createSignal(void 0),we.set(t,n)),n},St=t=>{let n=at.get(t);return n||(n=a.createSignal(!1),at.set(t,n)),n},Le=t=>{let n=Ve.get(t);return n||(n=a.createSignal(void 0),Ve.set(t,n)),n},lt=t=>{let n=ot.get(t);return n||(n=a.createSignal(!1),ot.set(t,n)),n},V=t=>{let n=Qe.get(t);return n||(n=a.createSignal(void 0),Qe.set(t,n)),n},Ee=(t,n)=>{const[,o]=Le(t);qe.add(t),ue.delete(t),o(n)},Je=t=>{for(const n of t)n.auth&&Ee(n.id,n.auth)},$t=t=>{qe.delete(t),ue.delete(t),Ve.get(t)?.[1](void 0),Qe.get(t)?.[1](void 0),we.get(t)?.[1](void 0),ae.get(t)?.dismiss(),ae.delete(t);const n=`\0${t}`;for(const o of ye)o.endsWith(n)&&ye.delete(o);for(const o of be.keys())o.endsWith(n)&&be.get(o)?.[1](void 0)},N=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),Z=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},ct=()=>{const t=new Set,n=[],o=r.sessions.current()?.server;o&&(t.add(o.id),n.push(o));for(const s of r.servers.list()){if(t.has(s))continue;const i=r.servers.get(s);i?.builtin&&(t.add(s),n.push(i))}if(n.length===0)for(const s of r.servers.list()){const i=r.servers.get(s);if(i){n.push(i);break}}return n},Ye=async t=>{const n=ct(),o=r.sessions.current()?.location,s=[];t&&s.push({directory:t}),o&&o.directory!==t&&s.push(o),s.length===0&&s.push(void 0),await Promise.all(n.flatMap(i=>s.map(async d=>{try{i.data.location.provider.invalidate(d),i.data.location.model.invalidate(d),await Promise.all([i.data.location.provider.sync(d),i.data.location.model.sync(d)])}catch{}})))},me=(t,n=!1)=>{const o=a.untrack(M);if(!n&&o!==void 0)return Promise.resolve(o);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&W)return W;if(!n&&ce>0&&Date.now()-ce<Ue)return Promise.resolve(void 0);const s=++Ae,i=m().listProfiles({},N(t)).then(d=>r.signal.aborted||s!==Ae?a.untrack(M):(ce=0,X(d.profiles),Je(d.profiles),d.profiles)).catch(()=>{s===Ae&&(ce=Date.now())}).finally(()=>{W===i&&(W=null)});return W=i,i},Xe=t=>{if(!t)return!1;const n=M();return n===void 0?Xr(t):n.some(o=>o.id===t)},dt=t=>M()?.find(n=>n.id===t),Q=(t,n)=>{if(n?.profileName)return n.profileName;const o=dt(t);return o?.name?o.name:Zr(t)},$e=(t,n,o,s)=>{const i=re(t,n);if(s!==void 0){const p=Ge.get(i)??0;if(s<p)return;Ge.set(i,s)}else Ge.set(i,He.get(i)??0);const[,d]=st(t,n);ye.add(i),ze.delete(i),d(o)},Ze=(t,n,o,s=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const i=re(t,n);if(!s){if(ye.has(i)||Me.has(i))return Promise.resolve();const g=ze.get(i);if(g!==void 0&&Date.now()-g<Ue)return Promise.resolve()}const d=Se(i);Me.add(i);const p=m().getState({sessionID:t,profileId:n},N(o)).then(g=>{r.signal.aborted||$e(t,n,g,d)}).catch(()=>{ze.set(i,Date.now())}).finally(()=>{Me.delete(i)});return Ke.set(i,p),p.finally(()=>{Ke.get(i)===p&&Ke.delete(i)}),p},xe=(t,n,o=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const s=t??"*";if(!o){if(t&&qe.has(t)||Ce.has(s))return Promise.resolve(void 0);const i=ue.get(s);if(i!==void 0&&Date.now()-i<Ue)return Promise.resolve(void 0)}return Ce.add(s),t&&lt(t)[1](!0),m().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},N(n)).then(i=>{if(!r.signal.aborted){ue.delete(s);for(const d of i.statuses)Ee(d.profileId,d.auth);return i}}).catch(()=>{ue.set(s,Date.now())}).finally(()=>{Ce.delete(s),t&&lt(t)[1](!1)})},er=(t,n,o)=>{if(!t||!n)return;const s=re(t,n),i=!ye.has(s)&&!Me.has(s)&&(()=>{const p=ze.get(s);return p===void 0||Date.now()-p>=Ue})(),d=!qe.has(n)&&!Ce.has(n)&&!Ce.has("*")&&(()=>{const p=ue.get(n);return p===void 0||Date.now()-p>=Ue})();!i&&!d||queueMicrotask(()=>{a.untrack(()=>{me(o),i&&Ze(t,n,o,!1),d&&xe(n,o,!1)})})},ke=(t,n,o=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const s=de.get(t);if(s&&!o)return s;const[,i]=Ct(t),[,d]=St(t);d(!0);const p=m().getUsage({profileId:t,force:o},N(n)).then(g=>{if(!r.signal.aborted)return de.get(t)===p&&i(g),g}).catch(g=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return de.get(t)===p&&i(l),l}).finally(()=>{de.get(t)===p&&(de.delete(t),d(!1))});return de.set(t,p),p},xt=async(t,n)=>{const o=Z(),s=n??o?.directory,i=[xe(t,s,!0),me(s,!0),ke(t,s,!0)],d=new Set;o&&(d.add(o.sessionID),i.push(Ze(o.sessionID,t,s,!0)));const p=`\0${t}`;for(const g of be.keys()){if(!g.endsWith(p))continue;const l=g.slice(0,-p.length);!l||d.has(l)||(d.add(l),i.push(Ze(l,t,s,!0)))}await Promise.all(i)},ut=async(t,n)=>{const o=r.screen.current();if(!o)return!1;const s=()=>{const i=o.composer.model(),d=r.sessions.current()?.server??ct()[0],p=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(p)??[]).filter(b=>b.providerID===t),P=[];i?.modelID&&l.some(b=>(b.modelID??b.id)===i.modelID)&&P.push(i.modelID);for(const b of l){const k=b.modelID??b.id;k&&!P.includes(k)&&P.push(k)}for(const b of["claude-opus-5-5","claude-sonnet-5-5"])P.includes(b)||P.push(b);for(const b of P)if(o.composer.setModel({providerID:t,modelID:b}))return!0;return!1};return s()?!0:(await Ye(n),s())},kt=async(t,n)=>{const[o,s]=V(t),i=a.untrack(o);i&&s({...i,cancelling:!0});try{await m().cancelLogin({profileId:t},N(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:U(d),variant:"error"})}finally{const d=a.untrack(o);d&&d.cancelling&&s({...d,cancelling:!1})}},tr=async(t,n,o)=>{const s=n.trim();if(!s)return!1;const[i,d]=V(t),p=a.untrack(i);p&&d({...p,submittingCode:!0});try{const g=await m().submitLoginCode({profileId:t,code:s},N(o));if(!g.submitted){const l=a.untrack(i);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const l=a.untrack(i);return l&&d({...l,submittingCode:!1,message:U(g)}),!1}finally{const g=a.untrack(i);g&&g.submittingCode&&d({...g,submittingCode:!1})}},rr=t=>{const[n,o]=V(t),s=a.untrack(n);s&&!s.active&&o(void 0)},Re=(t,n,o)=>{if(r.signal.aborted)return Promise.resolve(void 0);const s=pe.get(t);if(s)return s;const i=Q(t,void 0),[,d]=V(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),ae.get(t)?.dismiss();const p=r.toast.show({title:`Signing in to ${i}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{kt(t,n)}}]});ae.set(t,p);const g=m().loginProfile({profileId:t},N(n)).then(async l=>{if(!r.signal.aborted){if(Ee(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await xt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${Q(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${Q(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${Q(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${Q(l.profileId,void 0)} sign-in timed out`:`${Q(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const P=U(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:P,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${i} sign-in failed`,description:P,variant:"error"})}).finally(()=>{pe.get(t)===g&&pe.delete(t),ae.get(t)===p&&ae.delete(t),p.dismiss()});return pe.set(t,g),g},_t=[],je=m().events;je?.on&&_t.push(je.on("profilesChanged",t=>{const n=t?.data;n&&(ce=0,X(n.profiles),Je(n.profiles),n.reason==="removed"&&$t(n.profileId),Ye(Z()?.directory))},{signal:r.signal}),je.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[o,s]=V(n.profileId),i=a.untrack(o),d=sn(n.phase),p=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?i?.authUrl??null:null);s({profileId:n.profileId,active:d,phase:n.phase,authUrl:p,commandHint:n.commandHint??(n.phase==="tty_required"?i?.commandHint??null:null),message:n.message,submittingCode:d?i?.submittingCode??!1:!1,cancelling:d?i?.cancelling??!1:!1}),n.phase==="authenticated"&&!pe.has(n.profileId)&&xt(n.profileId,Z()?.directory)},{signal:r.signal}),je.on("authChanged",t=>{const n=t?.data;n&&(Ee(n.profileId,n.auth),n.auth.status==="authenticated"&&!pe.has(n.profileId)&&we.get(n.profileId)?.[0]()?.error&&ke(n.profileId,Z()?.directory,!0))},{signal:r.signal}),je.on("usageChanged",t=>{const n=t?.data?.profileId;!n||!we.has(n)||ke(n,Z()?.directory,!1)},{signal:r.signal})),queueMicrotask(()=>{me()});function pt(t){const[n,o]=a.createSignal(""),[s,i]=a.createSignal(null);let d;a.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const p=()=>Le(t.profileId)[0](),g=()=>lt(t.profileId)[0](),l=()=>V(t.profileId)[0](),P=()=>{const f=p()?.status;return f==="unauthenticated"||f==="expired"},b=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:P()||!!(t.showWhenHealthy&&p()?.status==="authenticated")},k=async(f,c)=>{try{await r.system.copy(f),i(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&s()===c&&i(null)},1800)}catch(h){r.toast.show({title:"Copy failed",description:U(h),variant:"error"})}},q=async()=>{const f=n().trim();if(!f)return;await tr(t.profileId,f,t.directory)&&o("")},_=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||P()?"warning":"neutral"};return e.createComponent(a.Show,{get when(){return b()},get children(){var f=$r();return e.insert(f,e.createComponent(a.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(a.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(a.Show,{get when(){return P()},get fallback(){return e.createComponent(a.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(j,(()=>{var E=e.memo(()=>!!p()?.accountEmail);return()=>E()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(j,()=>wt(l().phase)),e.insert($,e.createComponent(a.Show,{get when(){return l()?.message},get children(){var E=bt();return e.insert(E,()=>l().message),E}}),null),c})(),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>rr(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert($,e.createComponent(a.Show,{get when(){return l()?.message??p()?.message},children:E=>(()=>{var T=bt();return e.insert(T,E),T})()}),null),c})(),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(a.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var h=xr(),$=h.firstChild;return e.insert($,c),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return s()==="cmd"?"check-small":"copy"},onClick:()=>{k(c(),"cmd")},get children(){return s()==="cmd"?"Copied":"Copy"}}),null),h})()}),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(j,()=>wt(l().phase)),e.insert($,e.createComponent(a.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==wt(l().phase)},get children(){var E=bt();return e.insert(E,()=>l().message),E}}),null),c})(),e.createComponent(a.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var h=Oe();return e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return s()==="url"?"check-small":"copy"},onClick:()=>{k(c(),"url")},get children(){return s()==="url"?"Copied":"Copy"}}),null),h})()}),e.createComponent(a.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Sr();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:o,onSubmit:()=>{q()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{q()},children:"Submit"}),null),c}}),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{kt(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var h=_(),$=P()||l()?.phase==="error"?"alert":void 0;return h!==c.e&&e.setAttribute(f,"data-tone",c.e=h),$!==c.t&&e.setAttribute(f,"role",c.t=$),c},{e:void 0,t:void 0}),f}})}function nr(t,n){I(o=>{const[s,i]=a.createSignal(!1),[d,p]=a.createSignal(!1),[g,l]=a.createSignal(null),P=async()=>{if(!d()){l(null),p(!0);try{const b=await m().removeProfile({profileId:t.id,deleteConfigDir:s()},N(n));X(b.profiles),Je(b.profiles),$t(b.removedId),await Ye(n),r.screen.current()?.composer.model()?.providerID===b.removedId&&b.profiles.length>0&&await ut(b.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:b.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(b){l(U(b))}finally{p(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var b=it();return e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{P()},children:"Remove profile"}),null),b})()},get children(){var b=_r(),k=b.firstChild,q=k.nextSibling;return e.insert(k,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(q,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return s()},onChange:i,get disabled(){return d()}})),e.insert(b,e.createComponent(a.Show,{get when(){return s()},get children(){var _=kr(),f=_.firstChild,c=f.nextSibling,h=c.firstChild,$=h.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert($,()=>t.configDir),_}}),null),e.insert(b,e.createComponent(a.Show,{get when(){return g()},children:_=>(()=>{var f=Ft(),c=f.firstChild,h=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(h,_),f})()}),null),b}})})}function mt(t){const o=Z()?.directory;me(o),I(s=>{const i=t?.trim()??"",[d,p]=a.createSignal(i),[g,l]=a.createSignal(i?Kt(i):""),[P,b]=a.createSignal(!1),[k,q]=a.createSignal(""),[_,f]=a.createSignal(!0),[c,h]=a.createSignal(!0),[$,j]=a.createSignal(!1),[E,T]=a.createSignal(null),[O,Be]=a.createSignal(null),[L,J]=a.createSignal(!1),_e=a.createMemo(()=>{const y=new Set,v=new Set((M()??[]).map(S=>S.id)),x=o?{directory:o}:r.sessions.current()?.location;for(const S of ct()){const H=S.data.location.provider.list(x)??[];for(const K of H)v.has(K.id)||y.add(K.id)}return y}),ee=a.createMemo(()=>{const y=g().trim(),v=d().trim().length>0;return!y&&!v&&!P()?null:Vt(y,M()??[],_e())}),ge=a.createMemo(()=>{const y=k().trim();return y||Qt(g(),M()??[],r.desktop?.os)}),fe=()=>!$()&&d().trim().length>0&&Vt(g(),M()??[],_e())===null;a.createEffect(()=>{if(!L())return;const y=O();if(!y)return;const v=V(y.id)[0]();v&&!v.active&&v.phase==="authenticated"&&(J(!1),s.close())});const Ie=y=>{p(y),T(null),P()||l(Kt(y))},he=y=>{b(!0),l(y.toLowerCase()),T(null)},Pe=async()=>{if(r.desktop)try{const v=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];v&&(q(v),T(null))}catch(y){T(U(y))}},ne=async()=>{if(!fe())return;const y=d().trim(),v=g().trim(),x=k().trim();T(null),j(!0);try{const S=await m().addProfile({name:y,id:v,...x?{configDir:x}:{}},N(o));X(S.profiles),Je(S.profiles),Ee(S.profile.id,S.auth),await Ye(o),c()&&await ut(S.profile.id,o),r.toast.show({title:`Added ${S.profile.name}`,description:S.profile.configDir,variant:"success"}),_()&&S.auth.status!=="authenticated"?(Be(S.profile),J(!0),Re(S.profile.id,o)):s.close()}catch(S){T(U(S))}finally{j(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!O())()?`Sign in to ${O().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!O())()?`Profile "${O().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(a.Show,{get when(){return!O()},get fallback(){return(()=>{var y=it();return e.insert(y,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return s.close},get children(){return(()=>{const v=O()?.id;return v&&V(v)[0]()?.active?"Skip for now":"Done"})()}})),y})()},get children(){var y=it();return e.insert(y,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return $()},get onClick(){return s.close},children:"Cancel"}),null),e.insert(y,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return $()},get disabled(){return!fe()},onClick:()=>{ne()},children:"Add profile"}),null),y}})},get children(){var y=Nt();return e.insert(y,e.createComponent(a.Show,{get when(){return O()},get fallback(){return[(()=>{var v=Ir();return v.firstChild,e.insert(v,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:Ie,onSubmit:()=>{ne()},get disabled(){return $()},autofocus:!0}),null),v})(),(()=>{var v=Pr();return v.firstChild,e.insert(v,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:he,onSubmit:()=>{ne()},get disabled(){return $()},get invalid(){return!!ee()}}),null),e.insert(v,e.createComponent(a.Show,{get when(){return ee()},get fallback(){return Mr()},children:x=>(()=>{var S=zr();return e.insert(S,x),S})()}),null),v})(),(()=>{var v=Dr(),x=v.firstChild,S=x.nextSibling,H=S.firstChild,K=S.nextSibling,et=K.firstChild,tt=et.nextSibling;return e.insert(H,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return Qt(g(),M()??[],r.desktop?.os)},get value(){return k()},onInput:u=>{q(u),T(null)},get disabled(){return $()}})),e.insert(S,e.createComponent(a.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return $()},onClick:()=>{Pe()},children:"Browse"})}}),null),e.insert(tt,ge),v})(),(()=>{var v=Ar();return e.insert(v,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return _()},onChange:f,get disabled(){return $()}}),null),e.insert(v,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:h,get disabled(){return $()}}),null),v})(),e.createComponent(a.Show,{get when(){return E()},children:v=>(()=>{var x=Ft(),S=x.firstChild,H=S.nextSibling;return e.insert(S,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(H,v),x})()})]},children:v=>[(()=>{var x=qr(),S=x.firstChild,H=S.firstChild,K=H.nextSibling;return e.insert(H,()=>v().name),e.insert(K,()=>v().id),x})(),(()=>{var x=Lr();return e.insert(x,()=>v().configDir),x})(),e.createComponent(pt,{get profileId(){return v().id},directory:o,showWhenHealthy:!0})]})),y}})})}function It(){const n=Z()?.directory;I(o=>{const[s,i]=a.createSignal(!1),[d,p]=a.createSignal(null),g=async k=>{i(!0);try{await me(n,!0),await xe(void 0,n,k)}finally{i(!1)}};queueMicrotask(()=>{g(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,P=async k=>{if(!d()){p(k);try{await ut(k,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},b=async k=>{if(r.desktop)try{await r.desktop.reveal(k)||r.toast.show({title:"Profile folder does not exist on disk yet",description:k,variant:"default"})}catch(q){r.toast.show({title:"Could not reveal folder",description:U(q),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var k=it();return e.insert(k,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return s()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(k,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),mt()},children:"Add profile"}),null),e.insert(k,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),k})()},get children(){var k=Nt();return e.insert(k,e.createComponent(a.Show,{get when(){return M()!==void 0},get fallback(){return(()=>{var q=Rr(),_=q.firstChild;return e.insert(q,e.createComponent(r.ui.Loader,{size:"small"}),_),q})()},get children(){return e.createComponent(a.Show,{get when(){return(M()??[]).length>0},get fallback(){return jr()},get children(){var q=Er();return e.insert(q,e.createComponent(a.For,{get each(){return(M()??[]).map(_=>_.id)},children:_=>{const f=()=>dt(_),c=()=>Le(_)[0]()??f()?.auth,h=()=>V(_)[0](),$=()=>an(c()?.status),j=()=>on(f()?.source),E=()=>l()===_,T=()=>f()?.source==="config",O=()=>T()||f()?.removable===!1,Be=()=>{const L=h();return L?L.active||L.phase==="tty_required"||L.phase==="error"||L.phase==="timeout":!1};return e.createComponent(a.Show,{get when(){return f()},children:L=>(()=>{var J=Br(),_e=J.firstChild,ee=_e.firstChild,ge=ee.firstChild,fe=ge.firstChild,Ie=fe.nextSibling,he=Ie.nextSibling,Pe=he.nextSibling,ne=ge.nextSibling,y=ne.firstChild,v=ee.nextSibling;return e.insert(fe,()=>L().name),e.insert(Ie,()=>L().id),e.insert(he,()=>$().label),e.insert(ge,e.createComponent(a.Show,{get when(){return j()},children:x=>(()=>{var S=Ut();return e.insert(S,x),S})()}),Pe),e.insert(Pe,()=>Jt(L().autoCompactWindow)),e.insert(ee,e.createComponent(a.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var x=Ot();return e.insert(x,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),x}}),ne),e.insert(y,()=>L().configDir),e.insert(ne,e.createComponent(a.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${L().name}`},size:"small",variant:"ghost-muted",onClick:()=>{b(L().configDir)}})}})}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",get variant(){return E()?"neutral":"contrast"},get icon(){return E()?"check-small":void 0},get busy(){return d()===L().id},get disabled(){return E()||!r.screen.current()},onClick:()=>{P(L().id)},get children(){return E()?"In use":"Use"}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!h()?.active},onClick:()=>{Re(L().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return O()},onClick:()=>nr(L(),n),children:"Remove"}),null),e.insert(J,e.createComponent(a.Show,{get when(){return O()},get children(){var x=Ot();return e.insert(x,()=>T()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),x}}),null),e.insert(J,e.createComponent(a.Show,{get when(){return Be()},get children(){return e.createComponent(pt,{get profileId(){return L().id},directory:n})}}),null),e.effect(x=>{var S=E()?"true":"false",H=$().tone,K=L().configDir;return S!==x.e&&e.setAttribute(J,"data-active",x.e=S),H!==x.t&&e.setAttribute(he,"data-tone",x.t=H),K!==x.a&&e.setAttribute(y,"title",x.a=K),x},{e:void 0,t:void 0,a:void 0}),J})()})}})),q}})}})),k}})})}function ir(t){const n=a.createUniqueId(),[o,s]=a.createSignal(null),[i,d]=a.createSignal(null),[p,g]=a.createSignal(!1),[l,P]=a.createSignal(null),[b,k]=a.createSignal(Date.now());let q=a.untrack(()=>{const u=t.screen.composer.model()?.providerID;return Xe(u)?u:""});const _=()=>{const u=t.screen.composer.model()?.providerID;return Xe(u)?(q=u,u):q},f=()=>t.session.id,c=()=>t.session.directory,h=()=>{const u=_();return u?st(f(),u)[0]():void 0},$=()=>{const u=_();return u?Ct(u)[0]():void 0},j=()=>{const u=_();return u?St(u)[0]():!1},E=()=>{const u=_();return u?Le(u)[0]():void 0},T=()=>{const u=_();return u?V(u)[0]():void 0};a.createEffect(()=>{const u=f(),z=_(),F=c();z&&a.untrack(()=>{me(F),Ze(u,z,F,!0),xe(z,F,!1),ke(z,F,!1).then(()=>{r.signal.aborted||k(Date.now())})})});const O=()=>h()?.mode??"auto",Be=()=>yt.find(u=>u.id===O())??yt[1],L=()=>{const u=_();return u?dt(u):void 0},J=()=>{const u=_();return u?Q(u,h()):"Claude"},_e=()=>Jt(h()?.autoCompactWindow??L()?.autoCompactWindow),ee=()=>{const u=E()?.status;return u==="unauthenticated"||u==="expired"},ge=()=>{const u=h();return u?.busy?"busy":T()?.active||ee()?"warning":u?.lastError?"error":u?.connected?"connected":"idle"},fe=()=>{const u=h();return u?.busy?"Running":T()?.active?"Signing in":ee()?"Sign in required":u?.lastError?"Error":u?.connected?"Connected":"Standby"},Ie=()=>{const u=L()?.configDir,z=E()?.accountEmail;return`${J()} — ${fe()}${z?` · ${z}`:""}${u?` (${u})`:""}`},he=()=>l()??h()?.lastError??null,Pe=()=>ee()||T()?.active?null:rn($()?.credentialExpiresAt??E()?.credentialExpiresAt,b()),ne=async u=>{const z=_();if(!z||o()!==null||O()===u)return;const F=f(),oe=c();P(null),s(u);const ve=re(F,z),Y=Se(ve);try{const te=await m().setMode({sessionID:F,profileId:z,mode:u},N(oe));$e(F,z,te,Y)}catch(te){P(U(te))}finally{s(null)}},y=()=>h()?.chrome??!1,v=async u=>{const z=_();if(!z||i()!==null||y()===u)return;const F=f(),oe=c();P(null),d(u);const ve=re(F,z),Y=Se(ve);try{const te=await m().setChrome({sessionID:F,profileId:z,enabled:u},N(oe));$e(F,z,te,Y)}catch(te){P(U(te))}finally{d(null)}},x=async()=>{const u=_();if(!u||p())return;const z=f(),F=c();P(null),g(!0);const oe=re(z,u),ve=Se(oe);try{const Y=await m().resetSession({sessionID:z,profileId:u},N(F));$e(z,u,Y,ve),r.toast.show({title:`${Q(u,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){P(U(Y))}finally{g(!1)}},S=()=>{const u=_();!u||j()||ke(u,c(),!0).then(()=>{r.signal.aborted||k(Date.now())})},H=`${n}-mode`,K=`${n}-mode-hint`,et=`${n}-chrome`,tt=`${n}-chrome-hint`;return(()=>{var u=Tr(),z=u.firstChild,F=z.firstChild,oe=F.firstChild,ve=oe.nextSibling,Y=F.nextSibling,te=Y.firstChild,Te=z.nextSibling,Pt=Te.firstChild,ar=Pt.firstChild,ft=Pt.nextSibling,Dt=ft.nextSibling,At=Te.nextSibling,Mt=At.firstChild,or=Mt.firstChild,ht=Mt.nextSibling,zt=ht.nextSibling,qt=At.nextSibling,Lt=qt.firstChild,sr=Lt.firstChild,rt=sr.nextSibling,lr=rt.firstChild,cr=Lt.nextSibling,Et=qt.nextSibling,vt=Et.firstChild;return e.insert(ve,J),e.insert(Y,e.createComponent(a.Show,{get when(){return E()?.subscriptionType},children:C=>(()=>{var D=Ut();return e.insert(D,C),D})()}),te),e.insert(te,_e),e.insert(u,e.createComponent(a.Show,{get when(){return _()},children:C=>e.createComponent(pt,{get profileId(){return C()},get directory(){return c()}})}),Te),e.insert(u,e.createComponent(a.Show,{get when(){return he()},children:C=>(()=>{var D=Fr(),B=D.firstChild,A=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(A,C),e.effect(()=>e.setAttribute(D,"title",C())),D})()}),Te),e.insert(u,e.createComponent(a.Show,{get when(){return Pe()},children:C=>(()=>{var D=Nr(),B=D.firstChild,A=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(A,C),e.effect(()=>e.setAttribute(D,"title",C())),D})()}),Te),e.setAttribute(ar,"id",H),e.setAttribute(ft,"aria-labelledby",H),e.insert(ft,e.createComponent(a.For,{each:yt,children:C=>{const D=()=>O()===C.id,B=()=>o()===C.id;return(()=>{var A=Ht(),De=A.firstChild;return A.$$click=()=>{ne(C.id)},e.setAttribute(A,"aria-describedby",K),e.insert(De,()=>C.label),e.insert(A,e.createComponent(a.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(a.Show,{get when(){return D()},get children(){var R=Wt();return e.insert(R,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),R}})}}),null),e.effect(R=>{var ie=D(),se=o()!==null;return ie!==R.e&&e.setAttribute(A,"aria-pressed",R.e=ie),se!==R.t&&(A.disabled=R.t=se),R},{e:void 0,t:void 0}),A})()}})),e.setAttribute(Dt,"id",K),e.insert(Dt,()=>Be().detail),e.setAttribute(or,"id",et),e.setAttribute(ht,"aria-labelledby",et),e.insert(ht,e.createComponent(a.For,{each:Yr,children:C=>{const D=()=>y()===C.enabled,B=()=>i()===C.enabled;return(()=>{var A=Ht(),De=A.firstChild;return A.$$click=()=>{v(C.enabled)},e.setAttribute(A,"aria-describedby",tt),e.insert(De,()=>C.label),e.insert(A,e.createComponent(a.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(a.Show,{get when(){return D()},get children(){var R=Wt();return e.insert(R,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),R}})}}),null),e.effect(R=>{var ie=D(),se=i()!==null;return ie!==R.e&&e.setAttribute(A,"aria-pressed",R.e=ie),se!==R.t&&(A.disabled=R.t=se),R},{e:void 0,t:void 0}),A})()}})),e.setAttribute(zt,"id",tt),e.insert(zt,()=>y()?"Claude can drive your browser via the Claude in Chrome extension.":"Uses your Claude settings. Turn on to let Claude drive your browser."),rt.$$click=S,e.insert(rt,e.createComponent(a.Show,{get when(){return j()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),lr),e.insert(cr,e.createComponent(a.Show,{get when(){return $()},get fallback(){return(()=>{var C=Gt();return e.insert(C,()=>j()?"Loading quota...":"Click Refresh to load quota."),C})()},children:C=>e.createComponent(a.Show,{get when(){return e.memo(()=>!C().error)()&&C().buckets.length>0},get fallback(){return(()=>{var D=Gt();return e.insert(D,()=>C().error??"No quota data available."),D})()},get children(){return[e.createComponent(a.For,{get each(){return C().buckets},children:D=>{const B=Math.max(0,Math.min(100,Math.round(D.remainingPercent))),A=tn(B),De=Xt(D.resetLabel);return(()=>{var R=Wr(),ie=R.firstChild,se=ie.firstChild,Rt=se.firstChild,dr=ie.nextSibling,jt=dr.firstChild;return e.insert(se,()=>D.label,Rt),e.insert(Rt,`${B}% left`),e.insert(ie,e.createComponent(a.Show,{when:De,get children(){var Bt=Ur();return e.insert(Bt,De),Bt}}),null),e.setAttribute(jt,"data-tone",A),e.setStyleProperty(jt,"width",`${B}%`),R})()}}),e.createComponent(a.Show,{get when(){return C().activity.length>0},get children(){var D=Or();return e.insert(D,e.createComponent(a.For,{get each(){return C().activity},children:B=>(()=>{var A=Hr();return e.insert(A,()=>Zt(B)),A})()})),D}})]}})})),e.insert(Et,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{x()},children:"Reset session"}),vt),e.insert(vt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),mt()},children:"Add profile"}),null),e.insert(vt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),It()},children:"Manage"}),null),e.effect(C=>{var D=Ie(),B=ge(),A=j();return D!==C.e&&e.setAttribute(z,"title",C.e=D),B!==C.t&&e.setAttribute(oe,"data-state",C.t=B),A!==C.a&&(rt.disabled=C.a=A),C},{e:void 0,t:void 0,a:void 0}),u})()}r.add(le.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!Xe(n))return;const o=t.session.id,s=t.session.directory,[i]=a.untrack(()=>st(o,n)),[d]=a.untrack(()=>Le(n)),[p]=a.untrack(()=>V(n));er(o,n,s);const g=i(),l=d(),P=p(),b=g?.mode??"auto",k=Q(n,g),q=l?.status==="unauthenticated"||l?.status==="expired",_=Jr[b];let f,c="Standby";return g?.busy?(f="success",c="Running"):P?.active?(f="warning",c="Signing in..."):q?(f="warning",c="Sign in required"):g?.lastError?(f="danger",c="Error"):g?.connected&&(f="success",c="Connected"),{icon:"brain",label:_,title:`${k} — ${c}`,tone:f}},menu:t=>ir(t)});const gt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(Xe(n))return n;const o=await me(t)??M()??[];if(o.length!==0)return o.length===1?o[0].id:a.runWithOwner(w,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(s=>({title:s.name,description:s.configDir,value:s.id}))}))};return r.add(le.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";mt(n||void 0)}})),r.add(le.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{It()}})),r.add(le.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await gt(t.directory);if(!n)return;const o=re(t.sessionID,n),s=Se(o);try{const i=await m().resetSession({sessionID:t.sessionID,profileId:n},N(t.directory));$e(t.sessionID,n,i,s),r.toast.show({title:`${Q(n,i)} session reset`,variant:"success"})}catch(i){r.toast.show({title:"Failed to reset Claude session",description:U(i),variant:"error"})}}})),r.add(le.Command,()=>({id:"chrome",title:"Claude Multiuser: Toggle Claude in Chrome",section:"session",slash:{name:"claude-chrome"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session",variant:"default"});return}const n=await gt(t.directory);if(!n)return;const o=re(t.sessionID,n);try{const s=await m().getState({sessionID:t.sessionID,profileId:n},N(t.directory)),i=Se(o),d=await m().setChrome({sessionID:t.sessionID,profileId:n,enabled:!s.chrome},N(t.directory));$e(t.sessionID,n,d,i),r.toast.show({title:`Claude in Chrome ${d.chrome?"on":"off"}`,description:d.chrome?"Make sure the Claude in Chrome extension is installed and connected.":void 0,variant:"success"})}catch(s){r.toast.show({title:"Failed to toggle Claude in Chrome",description:U(s),variant:"error"})}}})),r.add(le.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=Z(),n=await gt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=Q(n,void 0),s=r.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const i=await ke(n,t?.directory,!0);if(!i||r.signal.aborted)return;r.toast.show({title:i.error?`${o} quota error`:`${o} Quota & Resets`,description:nn(i),variant:i.error?"error":"default",duration:1e4})}catch(i){r.toast.show({title:`${o} quota error`,description:U(i),variant:"error"})}finally{s.dismiss()}}})),()=>{for(const t of _t)try{t()}catch{}for(const t of ae.values())try{t.dismiss()}catch{}ae.clear(),pe.clear(),be.clear(),ye.clear(),Me.clear(),ze.clear(),He.clear(),Ge.clear(),Ke.clear(),we.clear(),at.clear(),de.clear(),Ve.clear(),ot.clear(),qe.clear(),Ce.clear(),ue.clear(),Qe.clear()}}});e.delegateEvents(["click"]);exports.default=cn;
