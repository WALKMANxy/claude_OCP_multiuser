"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),ce=require("@opencode/plugin/gui"),ur=require("@opencode/plugin/rpc"),G={anyOf:[{type:"string"},{type:"null"}]},pr={anyOf:[{type:"number"},{type:"null"}]},Yt={type:"string",enum:["auto","accept-edits","default","plan"]},mr={type:"string",enum:["default","discovered","config","custom"]},gr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},We={type:"object",properties:{status:gr,accountEmail:G,subscriptionType:G,credentialExpiresAt:G,checkedAt:pr,message:G},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Fe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:mr,removable:{type:"boolean"},auth:We},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},fr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},hr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},vr={type:"object",properties:{profileId:{type:"string"},status:hr,auth:We,authUrl:G,commandHint:G,message:G},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Tt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},nt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:Yt,chrome:{type:"boolean"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:G,autoCompactWindow:{type:"number"},lastError:G},required:["sessionID","profileId","profileName","mode","chrome","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},br={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},yr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},wr={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:br},activity:{type:"array",items:yr},credentialExpiresAt:G,error:G},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Cr=ur.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Fe}},required:["profiles"],additionalProperties:!1}},getState:{input:Tt,output:nt},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:Yt},required:["sessionID","profileId","mode"],additionalProperties:!1},output:nt},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:nt},resetSession:{input:Tt,output:nt},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:wr},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Fe,profiles:{type:"array",items:Fe},auth:We},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Fe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:vr},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Fe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:fr,authUrl:G,commandHint:G,message:G},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1}}}});var bt=e.template("<p class=clm-auth-sub>"),Ne=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Sr=e.template("<div class=clm-code-row>"),Oe=e.template("<div class=clm-auth-actions>"),$r=e.template("<div class=clm-auth-box>"),xr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),kr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),_r=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),it=e.template("<div class=clm-dlg-footer>"),Ft=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Nt=e.template("<div class=clm-dlg>"),Ir=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Pr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Dr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Ar=e.template("<div class=clm-switch-group>"),Mr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),zr=e.template("<p class=clm-field-error>"),qr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Lr=e.template('<p class="clm-field-hint clm-mono">'),Er=e.template("<div class=clm-profile-list>"),Rr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),jr=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),Ot=e.template("<p class=clm-field-hint>"),Br=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),Ut=e.template("<span class=clm-chip>"),Tr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Claude in Chrome</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Fr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Nr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Wt=e.template("<span class=clm-check-icon aria-hidden=true>"),Ht=e.template("<button type=button class=clm-seg-btn><span>"),Gt=e.template("<p class=clm-hint>"),Or=e.template("<div class=clm-usage-footer>"),Ur=e.template("<span class=clm-usage-reset>"),Wr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Hr=e.template("<span>");const Ue=1e4,Gr=4e5,Kr=10080*60*1e3,Vr=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Qr=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),Jr={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},yt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],Yr=[{enabled:!1,label:"Off"},{enabled:!0,label:"On"}];function U(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const w=r.message;if(typeof w=="string"&&w.trim().length>0)return w}try{const w=JSON.stringify(r);return w===void 0?String(r):w}catch{return String(r)}}function Xr(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function Zr(r){const w=/^claude(\d+)$/.exec(r);return w?`Claude ${w[1]}`:r==="claude"?"Claude":r}function Kt(r){const I=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(I.length===0)return"";let p;return I[0]==="claude"?I.length===1?p="claude":I.length===2&&/^\d+$/.test(I[1])?p=`claude${I[1]}`:p=I.join("-"):I[0].startsWith("claude")?p=I.join("-"):p=`claude-${I.join("-")}`,p.slice(0,48).replace(/-+$/,"")}function Vt(r,w,I){const p=r.trim();return p?p==="claude"||p==="claude-agent"?`ID "${p}" is reserved so the built-in Claude Agent remains untouched.`:w.some(M=>M.id===p)?`A Claude profile with ID "${p}" already exists.`:Qr.has(p)||I.has(p)?`ID "${p}" conflicts with a built-in OpenCode provider.`:p.length<2||p.length>48?"Profile ID must be between 2 and 48 characters.":Vr.test(p)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function Qt(r,w,I){const p=r.trim()||"claude-custom",M=p.startsWith("claude")?`.${p}`:`.claude-${p}`;for(const X of w){const W=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(W&&W[1])return`${W[1]}${W[2]}${M}`}return I==="windows"?`~\\${M}`:`~/${M}`}function Jt(r){const w=typeof r=="number"&&Number.isFinite(r)&&r>0?r:Gr;return w>=1e3?`${Math.round(w/1e3)}k`:String(w)}function en(r){const w=r.trim().replace(/^resets\s+/i,"");if(!w)return"";let I="";try{I=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(I){const p=` (${I})`;if(w.toLowerCase().endsWith(p.toLowerCase()))return w.slice(0,-p.length).trim()}return w}function Xt(r){const w=en(r);return w?`resets ${w}`:""}function tn(r){return r<=15?"low":r<=40?"warn":"ok"}function Zt(r){const w=r.requests.toLocaleString("en-US"),I=r.sessions.toLocaleString("en-US"),p=r.sessions===1?"session":"sessions";return`${r.window}: ${w} req · ${I} ${p}`}function rn(r,w){if(!r)return null;const I=Date.parse(r);if(!Number.isFinite(I))return null;const p=I-w;if(p>Kr)return null;if(p<=0)return"Claude credentials expired. Sign in again to continue.";const M=Math.max(1,Math.ceil(p/6e4)),X=Math.floor(M/1440),W=Math.ceil(M/60),de=X>=1?`${X} ${X===1?"day":"days"}`:W>=1?`${W} ${W===1?"hour":"hours"}`:`${M}m`,De=new Date(I).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${de} (${De}).`}function nn(r){if(r.error)return r.error;const w=r.buckets.map(I=>{const p=Math.max(0,Math.min(100,Math.round(I.remainingPercent))),M=Xt(I.resetLabel);return`${I.label}: ${p}% left${M?` · ${M}`:""}`});return r.activity.length>0&&w.push(r.activity.map(Zt).join(" · ")),w.length>0?w.join(`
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
`,cn=ce.Plugin.define({setup(r){r.add(ce.Style,ln);const w=s.getOwner(),I=(t,n)=>s.runWithOwner(w,()=>r.dialogs.open(t,n)),p=()=>r.client.rpc(Cr),[M,X]=s.createSignal(void 0);let W=null,de=0,De=0;const ye=new Map,we=new Set,Ae=new Set,Me=new Map,He=new Map,Ge=new Map,Ke=new Map,ue=new Map,at=new Map,re=new Map,Ve=new Map,ot=new Map,ze=new Set,Ce=new Set,pe=new Map,Qe=new Map,me=new Map,oe=new Map,ne=(t,n)=>`${t}\0${n}`,Se=t=>{const n=(He.get(t)??0)+1;return He.set(t,n),n},st=(t,n)=>{const i=ne(t,n);let a=ye.get(i);return a||(a=s.createSignal(void 0),ye.set(i,a)),a},Ct=t=>{let n=ue.get(t);return n||(n=s.createSignal(void 0),ue.set(t,n)),n},St=t=>{let n=at.get(t);return n||(n=s.createSignal(!1),at.set(t,n)),n},qe=t=>{let n=Ve.get(t);return n||(n=s.createSignal(void 0),Ve.set(t,n)),n},lt=t=>{let n=ot.get(t);return n||(n=s.createSignal(!1),ot.set(t,n)),n},V=t=>{let n=Qe.get(t);return n||(n=s.createSignal(void 0),Qe.set(t,n)),n},Le=(t,n)=>{const[,i]=qe(t);ze.add(t),pe.delete(t),i(n)},Je=t=>{for(const n of t)n.auth&&Le(n.id,n.auth)},$t=t=>{ze.delete(t),pe.delete(t),Ve.get(t)?.[1](void 0),Qe.get(t)?.[1](void 0),ue.get(t)?.[1](void 0),oe.get(t)?.dismiss(),oe.delete(t);const n=`\0${t}`;for(const i of we)i.endsWith(n)&&we.delete(i);for(const i of ye.keys())i.endsWith(n)&&ye.get(i)?.[1](void 0)},N=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),Z=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},ct=()=>{const t=new Set,n=[],i=r.sessions.current()?.server;i&&(t.add(i.id),n.push(i));for(const a of r.servers.list()){if(t.has(a))continue;const o=r.servers.get(a);o?.builtin&&(t.add(a),n.push(o))}if(n.length===0)for(const a of r.servers.list()){const o=r.servers.get(a);if(o){n.push(o);break}}return n},Ye=async t=>{const n=ct(),i=r.sessions.current()?.location,a=[];t&&a.push({directory:t}),i&&i.directory!==t&&a.push(i),a.length===0&&a.push(void 0),await Promise.all(n.flatMap(o=>a.map(async d=>{try{o.data.location.provider.invalidate(d),o.data.location.model.invalidate(d),await Promise.all([o.data.location.provider.sync(d),o.data.location.model.sync(d)])}catch{}})))},ge=(t,n=!1)=>{const i=s.untrack(M);if(!n&&i!==void 0)return Promise.resolve(i);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&W)return W;if(!n&&de>0&&Date.now()-de<Ue)return Promise.resolve(void 0);const a=++De,o=p().listProfiles({},N(t)).then(d=>r.signal.aborted||a!==De?s.untrack(M):(de=0,X(d.profiles),Je(d.profiles),d.profiles)).catch(()=>{a===De&&(de=Date.now())}).finally(()=>{W===o&&(W=null)});return W=o,o},Xe=t=>{if(!t)return!1;const n=M();return n===void 0?Xr(t):n.some(i=>i.id===t)},dt=t=>M()?.find(n=>n.id===t),Q=(t,n)=>{if(n?.profileName)return n.profileName;const i=dt(t);return i?.name?i.name:Zr(t)},$e=(t,n,i,a)=>{const o=ne(t,n);if(a!==void 0){const m=Ge.get(o)??0;if(a<m)return;Ge.set(o,a)}else Ge.set(o,He.get(o)??0);const[,d]=st(t,n);we.add(o),Me.delete(o),d(i)},Ze=(t,n,i,a=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const o=ne(t,n);if(!a){if(we.has(o)||Ae.has(o))return Promise.resolve();const g=Me.get(o);if(g!==void 0&&Date.now()-g<Ue)return Promise.resolve()}const d=Se(o);Ae.add(o);const m=p().getState({sessionID:t,profileId:n},N(i)).then(g=>{r.signal.aborted||$e(t,n,g,d)}).catch(()=>{Me.set(o,Date.now())}).finally(()=>{Ae.delete(o)});return Ke.set(o,m),m.finally(()=>{Ke.get(o)===m&&Ke.delete(o)}),m},xe=(t,n,i=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=t??"*";if(!i){if(t&&ze.has(t)||Ce.has(a))return Promise.resolve(void 0);const o=pe.get(a);if(o!==void 0&&Date.now()-o<Ue)return Promise.resolve(void 0)}return Ce.add(a),t&&lt(t)[1](!0),p().getAuthStatus({...t?{profileId:t}:{},...i?{force:!0}:{}},N(n)).then(o=>{if(!r.signal.aborted){pe.delete(a);for(const d of o.statuses)Le(d.profileId,d.auth);return o}}).catch(()=>{pe.set(a,Date.now())}).finally(()=>{Ce.delete(a),t&&lt(t)[1](!1)})},er=(t,n,i)=>{if(!t||!n)return;const a=ne(t,n),o=!we.has(a)&&!Ae.has(a)&&(()=>{const m=Me.get(a);return m===void 0||Date.now()-m>=Ue})(),d=!ze.has(n)&&!Ce.has(n)&&!Ce.has("*")&&(()=>{const m=pe.get(n);return m===void 0||Date.now()-m>=Ue})();!o&&!d||queueMicrotask(()=>{s.untrack(()=>{ge(i),o&&Ze(t,n,i,!1),d&&xe(n,i,!1)})})},Ee=(t,n,i=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const a=re.get(t);if(a&&!i)return a;const[,o]=Ct(t),[,d]=St(t);d(!0);const m=p().getUsage({profileId:t,force:i},N(n)).then(g=>{if(!r.signal.aborted)return re.get(t)===m&&o(g),g}).catch(g=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return re.get(t)===m&&o(l),l}).finally(()=>{re.get(t)===m&&(re.delete(t),d(!1))});return re.set(t,m),m},xt=async(t,n)=>{const i=Z(),a=n??i?.directory,o=[xe(t,a,!0),ge(a,!0),Ee(t,a,!0)],d=new Set;i&&(d.add(i.sessionID),o.push(Ze(i.sessionID,t,a,!0)));const m=`\0${t}`;for(const g of ye.keys()){if(!g.endsWith(m))continue;const l=g.slice(0,-m.length);!l||d.has(l)||(d.add(l),o.push(Ze(l,t,a,!0)))}await Promise.all(o)},ut=async(t,n)=>{const i=r.screen.current();if(!i)return!1;const a=()=>{const o=i.composer.model(),d=r.sessions.current()?.server??ct()[0],m=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(m)??[]).filter(b=>b.providerID===t),P=[];o?.modelID&&l.some(b=>(b.modelID??b.id)===o.modelID)&&P.push(o.modelID);for(const b of l){const k=b.modelID??b.id;k&&!P.includes(k)&&P.push(k)}for(const b of["claude-opus-5-5","claude-sonnet-5-5"])P.includes(b)||P.push(b);for(const b of P)if(i.composer.setModel({providerID:t,modelID:b}))return!0;return!1};return a()?!0:(await Ye(n),a())},kt=async(t,n)=>{const[i,a]=V(t),o=s.untrack(i);o&&a({...o,cancelling:!0});try{await p().cancelLogin({profileId:t},N(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:U(d),variant:"error"})}finally{const d=s.untrack(i);d&&d.cancelling&&a({...d,cancelling:!1})}},tr=async(t,n,i)=>{const a=n.trim();if(!a)return!1;const[o,d]=V(t),m=s.untrack(o);m&&d({...m,submittingCode:!0});try{const g=await p().submitLoginCode({profileId:t,code:a},N(i));if(!g.submitted){const l=s.untrack(o);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const l=s.untrack(o);return l&&d({...l,submittingCode:!1,message:U(g)}),!1}finally{const g=s.untrack(o);g&&g.submittingCode&&d({...g,submittingCode:!1})}},rr=t=>{const[n,i]=V(t),a=s.untrack(n);a&&!a.active&&i(void 0)},Re=(t,n,i)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=me.get(t);if(a)return a;const o=Q(t,void 0),[,d]=V(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),oe.get(t)?.dismiss();const m=r.toast.show({title:`Signing in to ${o}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{kt(t,n)}}]});oe.set(t,m);const g=p().loginProfile({profileId:t},N(n)).then(async l=>{if(!r.signal.aborted){if(Le(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await xt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${Q(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${Q(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${Q(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${Q(l.profileId,void 0)} sign-in timed out`:`${Q(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const P=U(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:P,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${o} sign-in failed`,description:P,variant:"error"})}).finally(()=>{me.get(t)===g&&me.delete(t),oe.get(t)===m&&oe.delete(t),m.dismiss()});return me.set(t,g),g},_t=[],je=p().events;je?.on&&_t.push(je.on("profilesChanged",t=>{const n=t?.data;n&&(de=0,X(n.profiles),Je(n.profiles),n.reason==="removed"&&$t(n.profileId),Ye(Z()?.directory))},{signal:r.signal}),je.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[i,a]=V(n.profileId),o=s.untrack(i),d=sn(n.phase),m=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?o?.authUrl??null:null);a({profileId:n.profileId,active:d,phase:n.phase,authUrl:m,commandHint:n.commandHint??(n.phase==="tty_required"?o?.commandHint??null:null),message:n.message,submittingCode:d?o?.submittingCode??!1:!1,cancelling:d?o?.cancelling??!1:!1}),n.phase==="authenticated"&&!me.has(n.profileId)&&xt(n.profileId,Z()?.directory)},{signal:r.signal}),je.on("authChanged",t=>{const n=t?.data;n&&(Le(n.profileId,n.auth),n.auth.status==="authenticated"&&!me.has(n.profileId)&&ue.get(n.profileId)?.[0]()?.error&&Ee(n.profileId,Z()?.directory,!0))},{signal:r.signal}),je.on("usageChanged",t=>{const n=t?.data?.profileId;!n||!ue.has(n)||re.has(n)||p().getUsage({profileId:n,cachedOnly:!0},N(Z()?.directory)).then(i=>{if(r.signal.aborted||i.error||i.buckets.length===0||re.has(n))return;const a=ue.get(n);!a||i.fetchedAt<(a[0]()?.fetchedAt??0)||a[1](i)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{ge()});function pt(t){const[n,i]=s.createSignal(""),[a,o]=s.createSignal(null);let d;s.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const m=()=>qe(t.profileId)[0](),g=()=>lt(t.profileId)[0](),l=()=>V(t.profileId)[0](),P=()=>{const f=m()?.status;return f==="unauthenticated"||f==="expired"},b=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:P()||!!(t.showWhenHealthy&&m()?.status==="authenticated")},k=async(f,c)=>{try{await r.system.copy(f),o(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&a()===c&&o(null)},1800)}catch(h){r.toast.show({title:"Copy failed",description:U(h),variant:"error"})}},q=async()=>{const f=n().trim();if(!f)return;await tr(t.profileId,f,t.directory)&&i("")},_=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||P()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return b()},get children(){var f=$r();return e.insert(f,e.createComponent(s.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return P()},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(j,(()=>{var E=e.memo(()=>!!m()?.accountEmail);return()=>E()?`Signed in as ${m().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(j,()=>wt(l().phase)),e.insert($,e.createComponent(s.Show,{get when(){return l()?.message},get children(){var E=bt();return e.insert(E,()=>l().message),E}}),null),c})(),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>rr(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>m()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert($,e.createComponent(s.Show,{get when(){return l()?.message??m()?.message},children:E=>(()=>{var T=bt();return e.insert(T,E),T})()}),null),c})(),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(s.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var h=xr(),$=h.firstChild;return e.insert($,c),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{k(c(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),h})()}),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),h=c.firstChild,$=h.nextSibling,j=$.firstChild;return e.insert(h,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(j,()=>wt(l().phase)),e.insert($,e.createComponent(s.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==wt(l().phase)},get children(){var E=bt();return e.insert(E,()=>l().message),E}}),null),c})(),e.createComponent(s.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var h=Oe();return e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{k(c(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),h})()}),e.createComponent(s.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Sr();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:i,onSubmit:()=>{q()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{q()},children:"Submit"}),null),c}}),(()=>{var c=Oe();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{kt(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var h=_(),$=P()||l()?.phase==="error"?"alert":void 0;return h!==c.e&&e.setAttribute(f,"data-tone",c.e=h),$!==c.t&&e.setAttribute(f,"role",c.t=$),c},{e:void 0,t:void 0}),f}})}function nr(t,n){I(i=>{const[a,o]=s.createSignal(!1),[d,m]=s.createSignal(!1),[g,l]=s.createSignal(null),P=async()=>{if(!d()){l(null),m(!0);try{const b=await p().removeProfile({profileId:t.id,deleteConfigDir:a()},N(n));X(b.profiles),Je(b.profiles),$t(b.removedId),await Ye(n),r.screen.current()?.composer.model()?.providerID===b.removedId&&b.profiles.length>0&&await ut(b.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:b.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),i.close()}catch(b){l(U(b))}finally{m(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var b=it();return e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return i.close},children:"Cancel"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{P()},children:"Remove profile"}),null),b})()},get children(){var b=_r(),k=b.firstChild,q=k.nextSibling;return e.insert(k,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(q,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return a()},onChange:o,get disabled(){return d()}})),e.insert(b,e.createComponent(s.Show,{get when(){return a()},get children(){var _=kr(),f=_.firstChild,c=f.nextSibling,h=c.firstChild,$=h.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert($,()=>t.configDir),_}}),null),e.insert(b,e.createComponent(s.Show,{get when(){return g()},children:_=>(()=>{var f=Ft(),c=f.firstChild,h=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(h,_),f})()}),null),b}})})}function mt(t){const i=Z()?.directory;ge(i),I(a=>{const o=t?.trim()??"",[d,m]=s.createSignal(o),[g,l]=s.createSignal(o?Kt(o):""),[P,b]=s.createSignal(!1),[k,q]=s.createSignal(""),[_,f]=s.createSignal(!0),[c,h]=s.createSignal(!0),[$,j]=s.createSignal(!1),[E,T]=s.createSignal(null),[O,Be]=s.createSignal(null),[L,J]=s.createSignal(!1),ke=s.createMemo(()=>{const y=new Set,v=new Set((M()??[]).map(S=>S.id)),x=i?{directory:i}:r.sessions.current()?.location;for(const S of ct()){const H=S.data.location.provider.list(x)??[];for(const K of H)v.has(K.id)||y.add(K.id)}return y}),ee=s.createMemo(()=>{const y=g().trim(),v=d().trim().length>0;return!y&&!v&&!P()?null:Vt(y,M()??[],ke())}),fe=s.createMemo(()=>{const y=k().trim();return y||Qt(g(),M()??[],r.desktop?.os)}),he=()=>!$()&&d().trim().length>0&&Vt(g(),M()??[],ke())===null;s.createEffect(()=>{if(!L())return;const y=O();if(!y)return;const v=V(y.id)[0]();v&&!v.active&&v.phase==="authenticated"&&(J(!1),a.close())});const _e=y=>{m(y),T(null),P()||l(Kt(y))},ve=y=>{b(!0),l(y.toLowerCase()),T(null)},Ie=async()=>{if(r.desktop)try{const v=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];v&&(q(v),T(null))}catch(y){T(U(y))}},ie=async()=>{if(!he())return;const y=d().trim(),v=g().trim(),x=k().trim();T(null),j(!0);try{const S=await p().addProfile({name:y,id:v,...x?{configDir:x}:{}},N(i));X(S.profiles),Je(S.profiles),Le(S.profile.id,S.auth),await Ye(i),c()&&await ut(S.profile.id,i),r.toast.show({title:`Added ${S.profile.name}`,description:S.profile.configDir,variant:"success"}),_()&&S.auth.status!=="authenticated"?(Be(S.profile),J(!0),Re(S.profile.id,i)):a.close()}catch(S){T(U(S))}finally{j(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!O())()?`Sign in to ${O().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!O())()?`Profile "${O().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!O()},get fallback(){return(()=>{var y=it();return e.insert(y,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const v=O()?.id;return v&&V(v)[0]()?.active?"Skip for now":"Done"})()}})),y})()},get children(){var y=it();return e.insert(y,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return $()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(y,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return $()},get disabled(){return!he()},onClick:()=>{ie()},children:"Add profile"}),null),y}})},get children(){var y=Nt();return e.insert(y,e.createComponent(s.Show,{get when(){return O()},get fallback(){return[(()=>{var v=Ir();return v.firstChild,e.insert(v,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:_e,onSubmit:()=>{ie()},get disabled(){return $()},autofocus:!0}),null),v})(),(()=>{var v=Pr();return v.firstChild,e.insert(v,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:ve,onSubmit:()=>{ie()},get disabled(){return $()},get invalid(){return!!ee()}}),null),e.insert(v,e.createComponent(s.Show,{get when(){return ee()},get fallback(){return Mr()},children:x=>(()=>{var S=zr();return e.insert(S,x),S})()}),null),v})(),(()=>{var v=Dr(),x=v.firstChild,S=x.nextSibling,H=S.firstChild,K=S.nextSibling,et=K.firstChild,tt=et.nextSibling;return e.insert(H,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return Qt(g(),M()??[],r.desktop?.os)},get value(){return k()},onInput:u=>{q(u),T(null)},get disabled(){return $()}})),e.insert(S,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return $()},onClick:()=>{Ie()},children:"Browse"})}}),null),e.insert(tt,fe),v})(),(()=>{var v=Ar();return e.insert(v,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return _()},onChange:f,get disabled(){return $()}}),null),e.insert(v,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:h,get disabled(){return $()}}),null),v})(),e.createComponent(s.Show,{get when(){return E()},children:v=>(()=>{var x=Ft(),S=x.firstChild,H=S.nextSibling;return e.insert(S,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(H,v),x})()})]},children:v=>[(()=>{var x=qr(),S=x.firstChild,H=S.firstChild,K=H.nextSibling;return e.insert(H,()=>v().name),e.insert(K,()=>v().id),x})(),(()=>{var x=Lr();return e.insert(x,()=>v().configDir),x})(),e.createComponent(pt,{get profileId(){return v().id},directory:i,showWhenHealthy:!0})]})),y}})})}function It(){const n=Z()?.directory;I(i=>{const[a,o]=s.createSignal(!1),[d,m]=s.createSignal(null),g=async k=>{o(!0);try{await ge(n,!0),await xe(void 0,n,k)}finally{o(!1)}};queueMicrotask(()=>{g(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,P=async k=>{if(!d()){m(k);try{await ut(k,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{m(null)}}},b=async k=>{if(r.desktop)try{await r.desktop.reveal(k)||r.toast.show({title:"Profile folder does not exist on disk yet",description:k,variant:"default"})}catch(q){r.toast.show({title:"Could not reveal folder",description:U(q),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var k=it();return e.insert(k,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(k,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{i.close(),mt()},children:"Add profile"}),null),e.insert(k,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return i.close},children:"Done"}),null),k})()},get children(){var k=Nt();return e.insert(k,e.createComponent(s.Show,{get when(){return M()!==void 0},get fallback(){return(()=>{var q=Rr(),_=q.firstChild;return e.insert(q,e.createComponent(r.ui.Loader,{size:"small"}),_),q})()},get children(){return e.createComponent(s.Show,{get when(){return(M()??[]).length>0},get fallback(){return jr()},get children(){var q=Er();return e.insert(q,e.createComponent(s.For,{get each(){return(M()??[]).map(_=>_.id)},children:_=>{const f=()=>dt(_),c=()=>qe(_)[0]()??f()?.auth,h=()=>V(_)[0](),$=()=>an(c()?.status),j=()=>on(f()?.source),E=()=>l()===_,T=()=>f()?.source==="config",O=()=>T()||f()?.removable===!1,Be=()=>{const L=h();return L?L.active||L.phase==="tty_required"||L.phase==="error"||L.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:L=>(()=>{var J=Br(),ke=J.firstChild,ee=ke.firstChild,fe=ee.firstChild,he=fe.firstChild,_e=he.nextSibling,ve=_e.nextSibling,Ie=ve.nextSibling,ie=fe.nextSibling,y=ie.firstChild,v=ee.nextSibling;return e.insert(he,()=>L().name),e.insert(_e,()=>L().id),e.insert(ve,()=>$().label),e.insert(fe,e.createComponent(s.Show,{get when(){return j()},children:x=>(()=>{var S=Ut();return e.insert(S,x),S})()}),Ie),e.insert(Ie,()=>Jt(L().autoCompactWindow)),e.insert(ee,e.createComponent(s.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var x=Ot();return e.insert(x,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),x}}),ie),e.insert(y,()=>L().configDir),e.insert(ie,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${L().name}`},size:"small",variant:"ghost-muted",onClick:()=>{b(L().configDir)}})}})}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",get variant(){return E()?"neutral":"contrast"},get icon(){return E()?"check-small":void 0},get busy(){return d()===L().id},get disabled(){return E()||!r.screen.current()},onClick:()=>{P(L().id)},get children(){return E()?"In use":"Use"}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!h()?.active},onClick:()=>{Re(L().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return O()},onClick:()=>nr(L(),n),children:"Remove"}),null),e.insert(J,e.createComponent(s.Show,{get when(){return O()},get children(){var x=Ot();return e.insert(x,()=>T()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),x}}),null),e.insert(J,e.createComponent(s.Show,{get when(){return Be()},get children(){return e.createComponent(pt,{get profileId(){return L().id},directory:n})}}),null),e.effect(x=>{var S=E()?"true":"false",H=$().tone,K=L().configDir;return S!==x.e&&e.setAttribute(J,"data-active",x.e=S),H!==x.t&&e.setAttribute(ve,"data-tone",x.t=H),K!==x.a&&e.setAttribute(y,"title",x.a=K),x},{e:void 0,t:void 0,a:void 0}),J})()})}})),q}})}})),k}})})}function ir(t){const n=s.createUniqueId(),[i,a]=s.createSignal(null),[o,d]=s.createSignal(null),[m,g]=s.createSignal(!1),[l,P]=s.createSignal(null),[b,k]=s.createSignal(Date.now());let q=s.untrack(()=>{const u=t.screen.composer.model()?.providerID;return Xe(u)?u:""});const _=()=>{const u=t.screen.composer.model()?.providerID;return Xe(u)?(q=u,u):q},f=()=>t.session.id,c=()=>t.session.directory,h=()=>{const u=_();return u?st(f(),u)[0]():void 0},$=()=>{const u=_();return u?Ct(u)[0]():void 0},j=()=>{const u=_();return u?St(u)[0]():!1},E=()=>{const u=_();return u?qe(u)[0]():void 0},T=()=>{const u=_();return u?V(u)[0]():void 0};s.createEffect(()=>{const u=f(),z=_(),F=c();z&&s.untrack(()=>{ge(F),Ze(u,z,F,!0),xe(z,F,!1),Ee(z,F,!1).then(()=>{r.signal.aborted||k(Date.now())})})});const O=()=>h()?.mode??"auto",Be=()=>yt.find(u=>u.id===O())??yt[1],L=()=>{const u=_();return u?dt(u):void 0},J=()=>{const u=_();return u?Q(u,h()):"Claude"},ke=()=>Jt(h()?.autoCompactWindow??L()?.autoCompactWindow),ee=()=>{const u=E()?.status;return u==="unauthenticated"||u==="expired"},fe=()=>{const u=h();return u?.busy?"busy":T()?.active||ee()?"warning":u?.lastError?"error":u?.connected?"connected":"idle"},he=()=>{const u=h();return u?.busy?"Running":T()?.active?"Signing in":ee()?"Sign in required":u?.lastError?"Error":u?.connected?"Connected":"Standby"},_e=()=>{const u=L()?.configDir,z=E()?.accountEmail;return`${J()} — ${he()}${z?` · ${z}`:""}${u?` (${u})`:""}`},ve=()=>l()??h()?.lastError??null,Ie=()=>ee()||T()?.active?null:rn($()?.credentialExpiresAt??E()?.credentialExpiresAt,b()),ie=async u=>{const z=_();if(!z||i()!==null||O()===u)return;const F=f(),se=c();P(null),a(u);const be=ne(F,z),Y=Se(be);try{const te=await p().setMode({sessionID:F,profileId:z,mode:u},N(se));$e(F,z,te,Y)}catch(te){P(U(te))}finally{a(null)}},y=()=>h()?.chrome??!1,v=async u=>{const z=_();if(!z||o()!==null||y()===u)return;const F=f(),se=c();P(null),d(u);const be=ne(F,z),Y=Se(be);try{const te=await p().setChrome({sessionID:F,profileId:z,enabled:u},N(se));$e(F,z,te,Y)}catch(te){P(U(te))}finally{d(null)}},x=async()=>{const u=_();if(!u||m())return;const z=f(),F=c();P(null),g(!0);const se=ne(z,u),be=Se(se);try{const Y=await p().resetSession({sessionID:z,profileId:u},N(F));$e(z,u,Y,be),r.toast.show({title:`${Q(u,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){P(U(Y))}finally{g(!1)}},S=()=>{const u=_();!u||j()||Ee(u,c(),!0).then(()=>{r.signal.aborted||k(Date.now())})},H=`${n}-mode`,K=`${n}-mode-hint`,et=`${n}-chrome`,tt=`${n}-chrome-hint`;return(()=>{var u=Tr(),z=u.firstChild,F=z.firstChild,se=F.firstChild,be=se.nextSibling,Y=F.nextSibling,te=Y.firstChild,Te=z.nextSibling,Pt=Te.firstChild,ar=Pt.firstChild,ft=Pt.nextSibling,Dt=ft.nextSibling,At=Te.nextSibling,Mt=At.firstChild,or=Mt.firstChild,ht=Mt.nextSibling,zt=ht.nextSibling,qt=At.nextSibling,Lt=qt.firstChild,sr=Lt.firstChild,rt=sr.nextSibling,lr=rt.firstChild,cr=Lt.nextSibling,Et=qt.nextSibling,vt=Et.firstChild;return e.insert(be,J),e.insert(Y,e.createComponent(s.Show,{get when(){return E()?.subscriptionType},children:C=>(()=>{var D=Ut();return e.insert(D,C),D})()}),te),e.insert(te,ke),e.insert(u,e.createComponent(s.Show,{get when(){return _()},children:C=>e.createComponent(pt,{get profileId(){return C()},get directory(){return c()}})}),Te),e.insert(u,e.createComponent(s.Show,{get when(){return ve()},children:C=>(()=>{var D=Fr(),B=D.firstChild,A=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(A,C),e.effect(()=>e.setAttribute(D,"title",C())),D})()}),Te),e.insert(u,e.createComponent(s.Show,{get when(){return Ie()},children:C=>(()=>{var D=Nr(),B=D.firstChild,A=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(A,C),e.effect(()=>e.setAttribute(D,"title",C())),D})()}),Te),e.setAttribute(ar,"id",H),e.setAttribute(ft,"aria-labelledby",H),e.insert(ft,e.createComponent(s.For,{each:yt,children:C=>{const D=()=>O()===C.id,B=()=>i()===C.id;return(()=>{var A=Ht(),Pe=A.firstChild;return A.$$click=()=>{ie(C.id)},e.setAttribute(A,"aria-describedby",K),e.insert(Pe,()=>C.label),e.insert(A,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var R=Wt();return e.insert(R,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),R}})}}),null),e.effect(R=>{var ae=D(),le=i()!==null;return ae!==R.e&&e.setAttribute(A,"aria-pressed",R.e=ae),le!==R.t&&(A.disabled=R.t=le),R},{e:void 0,t:void 0}),A})()}})),e.setAttribute(Dt,"id",K),e.insert(Dt,()=>Be().detail),e.setAttribute(or,"id",et),e.setAttribute(ht,"aria-labelledby",et),e.insert(ht,e.createComponent(s.For,{each:Yr,children:C=>{const D=()=>y()===C.enabled,B=()=>o()===C.enabled;return(()=>{var A=Ht(),Pe=A.firstChild;return A.$$click=()=>{v(C.enabled)},e.setAttribute(A,"aria-describedby",tt),e.insert(Pe,()=>C.label),e.insert(A,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var R=Wt();return e.insert(R,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),R}})}}),null),e.effect(R=>{var ae=D(),le=o()!==null;return ae!==R.e&&e.setAttribute(A,"aria-pressed",R.e=ae),le!==R.t&&(A.disabled=R.t=le),R},{e:void 0,t:void 0}),A})()}})),e.setAttribute(zt,"id",tt),e.insert(zt,()=>y()?"Claude can drive your browser via the Claude in Chrome extension.":"Uses your Claude settings. Turn on to let Claude drive your browser."),rt.$$click=S,e.insert(rt,e.createComponent(s.Show,{get when(){return j()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),lr),e.insert(cr,e.createComponent(s.Show,{get when(){return $()},get fallback(){return(()=>{var C=Gt();return e.insert(C,()=>j()?"Loading quota...":"Click Refresh to load quota."),C})()},children:C=>e.createComponent(s.Show,{get when(){return e.memo(()=>!C().error)()&&C().buckets.length>0},get fallback(){return(()=>{var D=Gt();return e.insert(D,()=>C().error??"No quota data available."),D})()},get children(){return[e.createComponent(s.For,{get each(){return C().buckets},children:D=>{const B=Math.max(0,Math.min(100,Math.round(D.remainingPercent))),A=tn(B),Pe=Xt(D.resetLabel);return(()=>{var R=Wr(),ae=R.firstChild,le=ae.firstChild,Rt=le.firstChild,dr=ae.nextSibling,jt=dr.firstChild;return e.insert(le,()=>D.label,Rt),e.insert(Rt,`${B}% left`),e.insert(ae,e.createComponent(s.Show,{when:Pe,get children(){var Bt=Ur();return e.insert(Bt,Pe),Bt}}),null),e.setAttribute(jt,"data-tone",A),e.setStyleProperty(jt,"width",`${B}%`),R})()}}),e.createComponent(s.Show,{get when(){return C().activity.length>0},get children(){var D=Or();return e.insert(D,e.createComponent(s.For,{get each(){return C().activity},children:B=>(()=>{var A=Hr();return e.insert(A,()=>Zt(B)),A})()})),D}})]}})})),e.insert(Et,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return m()},class:"clm-action-btn",onClick:()=>{x()},children:"Reset session"}),vt),e.insert(vt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),mt()},children:"Add profile"}),null),e.insert(vt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),It()},children:"Manage"}),null),e.effect(C=>{var D=_e(),B=fe(),A=j();return D!==C.e&&e.setAttribute(z,"title",C.e=D),B!==C.t&&e.setAttribute(se,"data-state",C.t=B),A!==C.a&&(rt.disabled=C.a=A),C},{e:void 0,t:void 0,a:void 0}),u})()}r.add(ce.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!Xe(n))return;const i=t.session.id,a=t.session.directory,[o]=s.untrack(()=>st(i,n)),[d]=s.untrack(()=>qe(n)),[m]=s.untrack(()=>V(n));er(i,n,a);const g=o(),l=d(),P=m(),b=g?.mode??"auto",k=Q(n,g),q=l?.status==="unauthenticated"||l?.status==="expired",_=Jr[b];let f,c="Standby";return g?.busy?(f="success",c="Running"):P?.active?(f="warning",c="Signing in..."):q?(f="warning",c="Sign in required"):g?.lastError?(f="danger",c="Error"):g?.connected&&(f="success",c="Connected"),{icon:"brain",label:_,title:`${k} — ${c}`,tone:f}},menu:t=>ir(t)});const gt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(Xe(n))return n;const i=await ge(t)??M()??[];if(i.length!==0)return i.length===1?i[0].id:s.runWithOwner(w,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:i.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return r.add(ce.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";mt(n||void 0)}})),r.add(ce.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{It()}})),r.add(ce.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await gt(t.directory);if(!n)return;const i=ne(t.sessionID,n),a=Se(i);try{const o=await p().resetSession({sessionID:t.sessionID,profileId:n},N(t.directory));$e(t.sessionID,n,o,a),r.toast.show({title:`${Q(n,o)} session reset`,variant:"success"})}catch(o){r.toast.show({title:"Failed to reset Claude session",description:U(o),variant:"error"})}}})),r.add(ce.Command,()=>({id:"chrome",title:"Claude Multiuser: Toggle Claude in Chrome",section:"session",slash:{name:"claude-chrome"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session",variant:"default"});return}const n=await gt(t.directory);if(!n)return;const i=ne(t.sessionID,n);try{const a=await p().getState({sessionID:t.sessionID,profileId:n},N(t.directory)),o=Se(i),d=await p().setChrome({sessionID:t.sessionID,profileId:n,enabled:!a.chrome},N(t.directory));$e(t.sessionID,n,d,o),r.toast.show({title:`Claude in Chrome ${d.chrome?"on":"off"}`,description:d.chrome?"Make sure the Claude in Chrome extension is installed and connected.":void 0,variant:"success"})}catch(a){r.toast.show({title:"Failed to toggle Claude in Chrome",description:U(a),variant:"error"})}}})),r.add(ce.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=Z(),n=await gt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const i=Q(n,void 0),a=r.toast.show({title:`Fetching ${i} quota...`,variant:"loading",persistent:!0});try{const o=await Ee(n,t?.directory,!0);if(!o||r.signal.aborted)return;r.toast.show({title:o.error?`${i} quota error`:`${i} Quota & Resets`,description:nn(o),variant:o.error?"error":"default",duration:1e4})}catch(o){r.toast.show({title:`${i} quota error`,description:U(o),variant:"error"})}finally{a.dismiss()}}})),()=>{for(const t of _t)try{t()}catch{}for(const t of oe.values())try{t.dismiss()}catch{}oe.clear(),me.clear(),ye.clear(),we.clear(),Ae.clear(),Me.clear(),He.clear(),Ge.clear(),Ke.clear(),ue.clear(),at.clear(),re.clear(),Ve.clear(),ot.clear(),ze.clear(),Ce.clear(),pe.clear(),Qe.clear()}}});e.delegateEvents(["click"]);exports.default=cn;
