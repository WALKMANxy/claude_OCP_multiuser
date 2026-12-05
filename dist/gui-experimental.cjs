"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),o=require("solid-js"),he=require("@opencode/plugin/gui"),Sr=require("@opencode/plugin/rpc"),U={anyOf:[{type:"string"},{type:"null"}]},sr={anyOf:[{type:"number"},{type:"null"}]},Kt={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:sr,resetLabel:U},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},lr={type:"string",enum:["auto","accept-edits","default","plan"]},xr={type:"string",enum:["default","discovered","config","custom"]},kr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},He={type:"object",properties:{status:kr,accountEmail:U,subscriptionType:U,credentialExpiresAt:U,checkedAt:sr,message:U},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Oe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:xr,removable:{type:"boolean"},auth:He},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},_r={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Pr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Ir={type:"object",properties:{profileId:{type:"string"},status:Pr,auth:He,authUrl:U,commandHint:U,message:U},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Vt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Gt={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},Fe={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:lr,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:U,autoCompactWindow:{type:"number"},lastError:U},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},Dr={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Mr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Ar={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:Dr},activity:{type:"array",items:Mr},credentialExpiresAt:U,error:U},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},qr=Sr.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Oe}},required:["profiles"],additionalProperties:!1}},getState:{input:Vt,output:Fe},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:lr},required:["sessionID","profileId","mode"],additionalProperties:!1},output:Fe},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Fe},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Fe},resetSession:{input:Vt,output:Fe},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:Gt},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:Gt},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Ar},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[Kt,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Oe,profiles:{type:"array",items:Oe},auth:He},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Oe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:He},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Ir},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Oe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:_r,authUrl:U,commandHint:U,message:U},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:He},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:Kt},required:["profileId"],additionalProperties:!1}}}});var zr=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),Lr=e.template("<div class=clm-loading-row><span>Loading settings..."),Er=e.template("<div class=clm-loading-row><span>Couldn't load the settings: "),Pt=e.template("<div class=clm-switch-group>"),jr=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),Rr=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),Br=e.template("<div role=group class=clm-mode-grid>"),Tr=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat."),Or=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),Yt=e.template("<span class=clm-check-icon aria-hidden=true>"),Jt=e.template("<button type=button class=clm-seg-btn><span>"),It=e.template("<p class=clm-auth-sub>"),Ne=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Fr=e.template("<div class=clm-code-row>"),Ue=e.template("<div class=clm-auth-actions>"),Nr=e.template("<div class=clm-auth-box>"),Ur=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),Wr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),Hr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),st=e.template("<div class=clm-dlg-footer>"),Xt=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Zt=e.template("<div class=clm-dlg>"),Qr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Kr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Vr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Gr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),Yr=e.template("<p class=clm-field-error>"),Jr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Xr=e.template('<p class="clm-field-hint clm-mono">'),Zr=e.template("<div class=clm-profile-list>"),en=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),tn=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),er=e.template("<p class=clm-field-hint>"),rn=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),tr=e.template("<span class=clm-chip>"),nn=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: on in this chat'),an=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),on=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),sn=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),rr=e.template("<p class=clm-hint>"),ln=e.template("<div class=clm-usage-footer>"),cn=e.template("<span class=clm-usage-reset>"),dn=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),un=e.template("<span>");const We=1e4,pn=4e5,mn=10080*60*1e3,gn=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,fn=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),hn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},lt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}];function F(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const $=r.message;if(typeof $=="string"&&$.trim().length>0)return $}try{const $=JSON.stringify(r);return $===void 0?String(r):$}catch{return String(r)}}function vn(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function bn(r){const $=/^claude(\d+)$/.exec(r);return $?`Claude ${$[1]}`:r==="claude"?"Claude":r}function nr(r){const k=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(k.length===0)return"";let h;return k[0]==="claude"?k.length===1?h="claude":k.length===2&&/^\d+$/.test(k[1])?h=`claude${k[1]}`:h=k.join("-"):k[0].startsWith("claude")?h=k.join("-"):h=`claude-${k.join("-")}`,h.slice(0,48).replace(/-+$/,"")}function ir(r,$,k){const h=r.trim();return h?h==="claude"||h==="claude-agent"?`ID "${h}" is reserved so the built-in Claude Agent remains untouched.`:$.some(M=>M.id===h)?`A Claude profile with ID "${h}" already exists.`:fn.has(h)||k.has(h)?`ID "${h}" conflicts with a built-in OpenCode provider.`:h.length<2||h.length>48?"Profile ID must be between 2 and 48 characters.":gn.test(h)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function ar(r,$,k){const h=r.trim()||"claude-custom",M=h.startsWith("claude")?`.${h}`:`.claude-${h}`;for(const X of $){const W=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(W&&W[1])return`${W[1]}${W[2]}${M}`}return k==="windows"?`~\\${M}`:`~/${M}`}function or(r){const $=typeof r=="number"&&Number.isFinite(r)&&r>0?r:pn;return $>=1e3?`${Math.round($/1e3)}k`:String($)}function yn(r){const $=r.trim().replace(/^resets\s+/i,"");if(!$)return"";let k="";try{k=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(k){const h=` (${k})`;if($.toLowerCase().endsWith(h.toLowerCase()))return $.slice(0,-h.length).trim()}return $}function ct(r){const $=yn(r);return $?`resets ${$}`:""}const Qe=5;function wn(r){const $='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(r<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${$}</svg>`;if(r>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${$}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const k=2.375,h=2*Math.PI*k,M=(r/100*h).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${$}<circle cx="8" cy="8" r="${k}" fill="none" stroke="currentColor" stroke-width="${2*k}" stroke-dasharray="${M} ${h.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const Cn=Object.fromEntries(Array.from({length:100/Qe+1},(r,$)=>[`quota${$*Qe}`,wn($*Qe)])),$n={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function Sn(r){return r>=90?"low":r>=75?"warn":"ok"}function cr(r){const $=r.requests.toLocaleString("en-US"),k=r.sessions.toLocaleString("en-US"),h=r.sessions===1?"session":"sessions";return`${r.window}: ${$} req · ${k} ${h}`}function xn(r,$){if(!r)return null;const k=Date.parse(r);if(!Number.isFinite(k))return null;const h=k-$;if(h>mn)return null;if(h<=0)return"Claude credentials expired. Sign in again to continue.";const M=Math.max(1,Math.ceil(h/6e4)),X=Math.floor(M/1440),W=Math.ceil(M/60),se=X>=1?`${X} ${X===1?"day":"days"}`:W>=1?`${W} ${W===1?"hour":"hours"}`:`${M}m`,ke=new Date(k).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${se} (${ke}).`}function kn(r){if(r.error)return r.error;const $=r.buckets.map(k=>{const h=Math.max(0,Math.min(100,Math.round(k.remainingPercent))),M=ct(k.resetLabel);return`${k.label}: ${h}% left${M?` · ${M}`:""}`});return r.activity.length>0&&$.push(r.activity.map(cr).join(" · ")),$.length>0?$.join(`
`):"No quota data available."}function _n(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function Pn(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function In(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function Dt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const Dn=`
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
`,Mn=he.Plugin.define({icons:Cn,setup(r){r.add(he.Style,Dn);const $=o.getOwner(),k=(t,n)=>o.runWithOwner($,()=>r.dialogs.open(t,n)),h=()=>r.client.rpc(qr),[M,X]=o.createSignal(void 0);let W=null,se=0,ke=0;const ve=new Map,be=new Set,_e=new Set,Pe=new Map,Ke=new Map,Ve=new Map,Ge=new Map,le=new Map,dt=new Map,ut=new Map,Ye=new Set,re=new Map,Je=new Map,pt=new Map,Ie=new Set,ye=new Set,ce=new Map,Xe=new Map,de=new Map,ae=new Map,oe=(t,n)=>`${t}\0${n}`,De=t=>{const n=(Ke.get(t)??0)+1;return Ke.set(t,n),n},mt=(t,n)=>{const s=oe(t,n);let i=ve.get(s);return i||(i=o.createSignal(void 0),ve.set(s,i)),i},gt=t=>{let n=ut.get(t);return n||(n=o.createSignal(void 0),ut.set(t,n)),n},ft=t=>{let n=le.get(t);return n||(n=o.createSignal(void 0),le.set(t,n)),n},Mt=t=>{let n=dt.get(t);return n||(n=o.createSignal(!1),dt.set(t,n)),n},Me=t=>{let n=Je.get(t);return n||(n=o.createSignal(void 0),Je.set(t,n)),n},ht=t=>{let n=pt.get(t);return n||(n=o.createSignal(!1),pt.set(t,n)),n},Q=t=>{let n=Xe.get(t);return n||(n=o.createSignal(void 0),Xe.set(t,n)),n},Ae=(t,n)=>{const[,s]=Me(t);Ie.add(t),ce.delete(t),s(n)},Ze=t=>{for(const n of t)n.auth&&Ae(n.id,n.auth)},At=t=>{Ie.delete(t),ce.delete(t),Je.get(t)?.[1](void 0),Xe.get(t)?.[1](void 0),le.get(t)?.[1](void 0),ut.get(t)?.[1](void 0),Ye.delete(t),ae.get(t)?.dismiss(),ae.delete(t);const n=`\0${t}`;for(const s of be)s.endsWith(n)&&be.delete(s);for(const s of ve.keys())s.endsWith(n)&&ve.get(s)?.[1](void 0)},R=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),ne=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},vt=()=>{const t=new Set,n=[],s=r.sessions.current()?.server;s&&(t.add(s.id),n.push(s));for(const i of r.servers.list()){if(t.has(i))continue;const a=r.servers.get(i);a?.builtin&&(t.add(i),n.push(a))}if(n.length===0)for(const i of r.servers.list()){const a=r.servers.get(i);if(a){n.push(a);break}}return n},et=async t=>{const n=vt(),s=r.sessions.current()?.location,i=[];t&&i.push({directory:t}),s&&s.directory!==t&&i.push(s),i.length===0&&i.push(void 0),await Promise.all(n.flatMap(a=>i.map(async d=>{try{a.data.location.provider.invalidate(d),a.data.location.model.invalidate(d),await Promise.all([a.data.location.provider.sync(d),a.data.location.model.sync(d)])}catch{}})))},ue=(t,n=!1)=>{const s=o.untrack(M);if(!n&&s!==void 0)return Promise.resolve(s);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&W)return W;if(!n&&se>0&&Date.now()-se<We)return Promise.resolve(void 0);const i=++ke,a=h().listProfiles({},R(t)).then(d=>r.signal.aborted||i!==ke?o.untrack(M):(se=0,X(d.profiles),Ze(d.profiles),d.profiles)).catch(()=>{i===ke&&(se=Date.now())}).finally(()=>{W===a&&(W=null)});return W=a,a},tt=t=>{if(!t)return!1;const n=M();return n===void 0?vn(t):n.some(s=>s.id===t)},bt=t=>M()?.find(n=>n.id===t),K=(t,n)=>{if(n?.profileName)return n.profileName;const s=bt(t);return s?.name?s.name:bn(t)},qe=(t,n,s,i)=>{const a=oe(t,n);if(i!==void 0){const u=Ve.get(a)??0;if(i<u)return;Ve.set(a,i)}else Ve.set(a,Ke.get(a)??0);const[,d]=mt(t,n);be.add(a),Pe.delete(a),d(s)},rt=(t,n,s,i=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const a=oe(t,n);if(!i){if(be.has(a)||_e.has(a))return Promise.resolve();const m=Pe.get(a);if(m!==void 0&&Date.now()-m<We)return Promise.resolve()}const d=De(a);_e.add(a);const u=h().getState({sessionID:t,profileId:n},R(s)).then(m=>{r.signal.aborted||qe(t,n,m,d)}).catch(()=>{Pe.set(a,Date.now())}).finally(()=>{_e.delete(a)});return Ge.set(a,u),u.finally(()=>{Ge.get(a)===u&&Ge.delete(a)}),u},we=(t,n,s=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const i=t??"*";if(!s){if(t&&Ie.has(t)||ye.has(i))return Promise.resolve(void 0);const a=ce.get(i);if(a!==void 0&&Date.now()-a<We)return Promise.resolve(void 0)}return ye.add(i),t&&ht(t)[1](!0),h().getAuthStatus({...t?{profileId:t}:{},...s?{force:!0}:{}},R(n)).then(a=>{if(!r.signal.aborted){ce.delete(i);for(const d of a.statuses)Ae(d.profileId,d.auth);return a}}).catch(()=>{ce.set(i,Date.now())}).finally(()=>{ye.delete(i),t&&ht(t)[1](!1)})},dr=(t,n,s)=>{if(!t||!n)return;const i=oe(t,n),a=!be.has(i)&&!_e.has(i)&&(()=>{const u=Pe.get(i);return u===void 0||Date.now()-u>=We})(),d=!Ie.has(n)&&!ye.has(n)&&!ye.has("*")&&(()=>{const u=ce.get(n);return u===void 0||Date.now()-u>=We})();Ye.has(n)||(Ye.add(n),queueMicrotask(()=>{h().getLiveQuota({profileId:n},R(s)).then(u=>{const[m,l]=gt(n);u.live&&u.live.windows.length>0&&(!m()||u.live.at>m().at)&&l(u.live)}).catch(()=>Ye.delete(n))})),!(!a&&!d)&&queueMicrotask(()=>{o.untrack(()=>{ue(s),a&&rt(t,n,s,!1),d&&we(n,s,!1)})})},ze=(t,n,s=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const i=re.get(t);if(i&&!s)return i;const[,a]=ft(t),[,d]=Mt(t);d(!0);const u=h().getUsage({profileId:t,force:s},R(n)).then(m=>{if(!r.signal.aborted)return re.get(t)===u&&a(m),m}).catch(m=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:F(m)};return re.get(t)===u&&a(l),l}).finally(()=>{re.get(t)===u&&(re.delete(t),d(!1))});return re.set(t,u),u},qt=async(t,n)=>{const s=ne(),i=n??s?.directory,a=[we(t,i,!0),ue(i,!0),ze(t,i,!0)],d=new Set;s&&(d.add(s.sessionID),a.push(rt(s.sessionID,t,i,!0)));const u=`\0${t}`;for(const m of ve.keys()){if(!m.endsWith(u))continue;const l=m.slice(0,-u.length);!l||d.has(l)||(d.add(l),a.push(rt(l,t,i,!0)))}await Promise.all(a)},yt=async(t,n)=>{const s=r.screen.current();if(!s)return!1;const i=()=>{const a=s.composer.model(),d=r.sessions.current()?.server??vt()[0],u=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(u)??[]).filter(v=>v.providerID===t),D=[];a?.modelID&&l.some(v=>(v.modelID??v.id)===a.modelID)&&D.push(a.modelID);for(const v of l){const b=v.modelID??v.id;b&&!D.includes(b)&&D.push(b)}for(const v of["claude-opus-5-5","claude-sonnet-5-5"])D.includes(v)||D.push(v);for(const v of D)if(s.composer.setModel({providerID:t,modelID:v}))return!0;return!1};return i()?!0:(await et(n),i())},zt=async(t,n)=>{const[s,i]=Q(t),a=o.untrack(s);a&&i({...a,cancelling:!0});try{await h().cancelLogin({profileId:t},R(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:F(d),variant:"error"})}finally{const d=o.untrack(s);d&&d.cancelling&&i({...d,cancelling:!1})}},ur=async(t,n,s)=>{const i=n.trim();if(!i)return!1;const[a,d]=Q(t),u=o.untrack(a);u&&d({...u,submittingCode:!0});try{const m=await h().submitLoginCode({profileId:t,code:i},R(s));if(!m.submitted){const l=o.untrack(a);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return m.submitted}catch(m){const l=o.untrack(a);return l&&d({...l,submittingCode:!1,message:F(m)}),!1}finally{const m=o.untrack(a);m&&m.submittingCode&&d({...m,submittingCode:!1})}},pr=t=>{const[n,s]=Q(t),i=o.untrack(n);i&&!i.active&&s(void 0)},Le=(t,n,s)=>{if(r.signal.aborted)return Promise.resolve(void 0);const i=de.get(t);if(i)return i;const a=K(t,void 0),[,d]=Q(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),ae.get(t)?.dismiss();const u=r.toast.show({title:`Signing in to ${a}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{zt(t,n)}}]});ae.set(t,u);const m=h().loginProfile({profileId:t},R(n)).then(async l=>{if(!r.signal.aborted){if(Ae(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await qt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${K(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${K(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${K(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${K(l.profileId,void 0)} sign-in timed out`:`${K(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const D=F(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:D,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${a} sign-in failed`,description:D,variant:"error"})}).finally(()=>{de.get(t)===m&&de.delete(t),ae.get(t)===u&&ae.delete(t),u.dismiss()});return de.set(t,m),m},Lt=[],Ee=h().events;Ee?.on&&Lt.push(Ee.on("profilesChanged",t=>{const n=t?.data;n&&(se=0,X(n.profiles),Ze(n.profiles),n.reason==="removed"&&At(n.profileId),et(ne()?.directory))},{signal:r.signal}),Ee.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[s,i]=Q(n.profileId),a=o.untrack(s),d=In(n.phase),u=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?a?.authUrl??null:null);i({profileId:n.profileId,active:d,phase:n.phase,authUrl:u,commandHint:n.commandHint??(n.phase==="tty_required"?a?.commandHint??null:null),message:n.message,submittingCode:d?a?.submittingCode??!1:!1,cancelling:d?a?.cancelling??!1:!1}),n.phase==="authenticated"&&!de.has(n.profileId)&&qt(n.profileId,ne()?.directory)},{signal:r.signal}),Ee.on("authChanged",t=>{const n=t?.data;n&&(Ae(n.profileId,n.auth),n.auth.status==="authenticated"&&!de.has(n.profileId)&&le.get(n.profileId)?.[0]()?.error&&ze(n.profileId,ne()?.directory,!0))},{signal:r.signal}),Ee.on("usageChanged",t=>{const n=t?.data?.profileId,s=t?.data?.live;if(n&&s&&s.windows.length>0){const[i,a]=gt(n);(!i()||s.at>=i().at)&&a(s)}!n||!le.has(n)||re.has(n)||h().getUsage({profileId:n,cachedOnly:!0},R(ne()?.directory)).then(i=>{if(r.signal.aborted||i.error||i.buckets.length===0||re.has(n))return;const a=le.get(n);!a||i.fetchedAt<(a[0]()?.fetchedAt??0)||a[1](i)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{ue(),wt()});const[je,Et]=o.createSignal(void 0);function wt(t){return h().getChatDefaults({},R(t)).then(n=>{r.signal.aborted||Et(n)}).catch(()=>{})}function mr(t){const[n,s]=o.createSignal(void 0),[i,a]=o.createSignal(!1),[d,u]=o.createSignal(null),m=`clm-defaults-${Math.random().toString(36).slice(2,8)}`,l=()=>{u(null),h().getChatDefaults({},R(t.directory)).then(v=>{r.signal.aborted||s(v)}).catch(v=>{r.signal.aborted||u(F(v))})};l();const D=async v=>{if(!i()){a(!0);try{const b=await h().setChatDefaults(v,R(t.directory));r.signal.aborted||(s(b),Et(b))}catch(b){r.toast.show({title:"Couldn't save the settings",description:F(b),variant:"error"})}finally{a(!1)}}};return(()=>{var v=zr();return v.firstChild,e.insert(v,e.createComponent(o.Show,{get when(){return n()},get fallback(){return e.createComponent(o.Show,{get when(){return d()},get fallback(){return(()=>{var b=Lr(),S=b.firstChild;return e.insert(b,e.createComponent(r.ui.Loader,{size:"small"}),S),b})()},children:b=>(()=>{var S=Er(),y=S.firstChild;return y.firstChild,e.insert(y,b,null),e.insert(S,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",onClick:l,children:"Retry"}),null),S})()})},children:b=>[(()=>{var S=Pt();return e.insert(S,e.createComponent(r.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return b().codeMode},onChange:y=>{D({codeMode:y})},get disabled(){return i()}})),S})(),jr(),(()=>{var S=Rr(),y=S.firstChild;return e.setAttribute(y,"id",`${m}-mode`),S})(),(()=>{var S=Br();return e.setAttribute(S,"aria-labelledby",`${m}-mode`),e.insert(S,e.createComponent(o.For,{each:lt,children:y=>(()=>{var f=Jt(),c=f.firstChild;return f.$$click=()=>{D({mode:y.id})},e.insert(c,()=>y.label),e.insert(f,e.createComponent(o.Show,{get when(){return b().mode===y.id},get children(){var g=Yt();return e.insert(g,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),g}}),null),e.effect(g=>{var w=b().mode===y.id,L=i(),q=y.detail;return w!==g.e&&e.setAttribute(f,"aria-pressed",g.e=w),L!==g.t&&(f.disabled=g.t=L),q!==g.a&&e.setAttribute(f,"title",g.a=q),g},{e:void 0,t:void 0,a:void 0}),f})()})),S})(),Tr(),(()=>{var S=Pt();return e.insert(S,e.createComponent(r.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return b().remember},onChange:y=>{D({remember:y})},get disabled(){return i()}})),S})(),Or()]}),null),v})()}function Ct(t){const[n,s]=o.createSignal(""),[i,a]=o.createSignal(null);let d;o.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const u=()=>Me(t.profileId)[0](),m=()=>ht(t.profileId)[0](),l=()=>Q(t.profileId)[0](),D=()=>{const f=u()?.status;return f==="unauthenticated"||f==="expired"},v=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:D()||!!(t.showWhenHealthy&&u()?.status==="authenticated")},b=async(f,c)=>{try{await r.system.copy(f),a(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&i()===c&&a(null)},1800)}catch(g){r.toast.show({title:"Copy failed",description:F(g),variant:"error"})}},S=async()=>{const f=n().trim();if(!f)return;await ur(t.profileId,f,t.directory)&&s("")},y=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||D()?"warning":"neutral"};return e.createComponent(o.Show,{get when(){return v()},get children(){var f=Nr();return e.insert(f,e.createComponent(o.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(o.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(o.Show,{get when(){return D()},get fallback(){return e.createComponent(o.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=Ne(),g=c.firstChild,w=g.nextSibling,L=w.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(L,(()=>{var q=e.memo(()=>!!u()?.accountEmail);return()=>q()?`Signed in as ${u().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=Ne(),g=c.firstChild,w=g.nextSibling,L=w.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(L,()=>Dt(l().phase)),e.insert(w,e.createComponent(o.Show,{get when(){return l()?.message},get children(){var q=It();return e.insert(q,()=>l().message),q}}),null),c})(),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Le(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>pr(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),g=c.firstChild,w=g.nextSibling,L=w.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(L,()=>u()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(w,e.createComponent(o.Show,{get when(){return l()?.message??u()?.message},children:q=>(()=>{var B=It();return e.insert(B,q),B})()}),null),c})(),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Le(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{we(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),g=c.firstChild,w=g.nextSibling,L=w.firstChild;return e.insert(g,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(L,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(o.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var g=Ur(),w=g.firstChild;return e.insert(w,c),e.insert(g,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="cmd"?"check-small":"copy"},onClick:()=>{b(c(),"cmd")},get children(){return i()==="cmd"?"Copied":"Copy"}}),null),g})()}),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{we(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Le(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),g=c.firstChild,w=g.nextSibling,L=w.firstChild;return e.insert(g,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(L,()=>Dt(l().phase)),e.insert(w,e.createComponent(o.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Dt(l().phase)},get children(){var q=It();return e.insert(q,()=>l().message),q}}),null),c})(),e.createComponent(o.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var g=Ue();return e.insert(g,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(g,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="url"?"check-small":"copy"},onClick:()=>{b(c(),"url")},get children(){return i()==="url"?"Copied":"Copy"}}),null),g})()}),e.createComponent(o.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Fr();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:s,onSubmit:()=>{S()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{S()},children:"Submit"}),null),c}}),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{zt(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var g=y(),w=D()||l()?.phase==="error"?"alert":void 0;return g!==c.e&&e.setAttribute(f,"data-tone",c.e=g),w!==c.t&&e.setAttribute(f,"role",c.t=w),c},{e:void 0,t:void 0}),f}})}function gr(t,n){k(s=>{const[i,a]=o.createSignal(!1),[d,u]=o.createSignal(!1),[m,l]=o.createSignal(null),D=async()=>{if(!d()){l(null),u(!0);try{const v=await h().removeProfile({profileId:t.id,deleteConfigDir:i()},R(n));X(v.profiles),Ze(v.profiles),At(v.removedId),await et(n),r.screen.current()?.composer.model()?.providerID===v.removedId&&v.profiles.length>0&&await yt(v.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:v.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),s.close()}catch(v){l(F(v))}finally{u(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var v=st();return e.insert(v,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return s.close},children:"Cancel"}),null),e.insert(v,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{D()},children:"Remove profile"}),null),v})()},get children(){var v=Hr(),b=v.firstChild,S=b.nextSibling;return e.insert(b,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(S,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return i()},onChange:a,get disabled(){return d()}})),e.insert(v,e.createComponent(o.Show,{get when(){return i()},get children(){var y=Wr(),f=y.firstChild,c=f.nextSibling,g=c.firstChild,w=g.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(w,()=>t.configDir),y}}),null),e.insert(v,e.createComponent(o.Show,{get when(){return m()},children:y=>(()=>{var f=Xt(),c=f.firstChild,g=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(g,y),f})()}),null),v}})})}function $t(t){const s=ne()?.directory;ue(s),k(i=>{const a=t?.trim()??"",[d,u]=o.createSignal(a),[m,l]=o.createSignal(a?nr(a):""),[D,v]=o.createSignal(!1),[b,S]=o.createSignal(""),[y,f]=o.createSignal(!0),[c,g]=o.createSignal(!0),[w,L]=o.createSignal(!1),[q,B]=o.createSignal(null),[N,Re]=o.createSignal(null),[E,V]=o.createSignal(!1),Ce=o.createMemo(()=>{const _=new Set,C=new Set((M()??[]).map(I=>I.id)),P=s?{directory:s}:r.sessions.current()?.location;for(const I of vt()){const H=I.data.location.provider.list(P)??[];for(const G of H)C.has(G.id)||_.add(G.id)}return _}),Z=o.createMemo(()=>{const _=m().trim(),C=d().trim().length>0;return!_&&!C&&!D()?null:ir(_,M()??[],Ce())}),pe=o.createMemo(()=>{const _=b().trim();return _||ar(m(),M()??[],r.desktop?.os)}),me=()=>!w()&&d().trim().length>0&&ir(m(),M()??[],Ce())===null;o.createEffect(()=>{if(!E())return;const _=N();if(!_)return;const C=Q(_.id)[0]();C&&!C.active&&C.phase==="authenticated"&&(V(!1),i.close())});const $e=_=>{u(_),B(null),D()||l(nr(_))},ge=_=>{v(!0),l(_.toLowerCase()),B(null)},Se=async()=>{if(r.desktop)try{const C=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];C&&(S(C),B(null))}catch(_){B(F(_))}},ie=async()=>{if(!me())return;const _=d().trim(),C=m().trim(),P=b().trim();B(null),L(!0);try{const I=await h().addProfile({name:_,id:C,...P?{configDir:P}:{}},R(s));X(I.profiles),Ze(I.profiles),Ae(I.profile.id,I.auth),await et(s),c()&&await yt(I.profile.id,s),r.toast.show({title:`Added ${I.profile.name}`,description:I.profile.configDir,variant:"success"}),y()&&I.auth.status!=="authenticated"?(Re(I.profile),V(!0),Le(I.profile.id,s)):i.close()}catch(I){B(F(I))}finally{L(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!N())()?`Sign in to ${N().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!N())()?`Profile "${N().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(o.Show,{get when(){return!N()},get fallback(){return(()=>{var _=st();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return i.close},get children(){return(()=>{const C=N()?.id;return C&&Q(C)[0]()?.active?"Skip for now":"Done"})()}})),_})()},get children(){var _=st();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return w()},get onClick(){return i.close},children:"Cancel"}),null),e.insert(_,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return w()},get disabled(){return!me()},onClick:()=>{ie()},children:"Add profile"}),null),_}})},get children(){var _=Zt();return e.insert(_,e.createComponent(o.Show,{get when(){return N()},get fallback(){return[(()=>{var C=Qr();return C.firstChild,e.insert(C,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:$e,onSubmit:()=>{ie()},get disabled(){return w()},autofocus:!0}),null),C})(),(()=>{var C=Kr();return C.firstChild,e.insert(C,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return m()},onInput:ge,onSubmit:()=>{ie()},get disabled(){return w()},get invalid(){return!!Z()}}),null),e.insert(C,e.createComponent(o.Show,{get when(){return Z()},get fallback(){return Gr()},children:P=>(()=>{var I=Yr();return e.insert(I,P),I})()}),null),C})(),(()=>{var C=Vr(),P=C.firstChild,I=P.nextSibling,H=I.firstChild,G=I.nextSibling,nt=G.firstChild,it=nt.nextSibling;return e.insert(H,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return ar(m(),M()??[],r.desktop?.os)},get value(){return b()},onInput:St=>{S(St),B(null)},get disabled(){return w()}})),e.insert(I,e.createComponent(o.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return w()},onClick:()=>{Se()},children:"Browse"})}}),null),e.insert(it,pe),C})(),(()=>{var C=Pt();return e.insert(C,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return y()},onChange:f,get disabled(){return w()}}),null),e.insert(C,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:g,get disabled(){return w()}}),null),C})(),e.createComponent(o.Show,{get when(){return q()},children:C=>(()=>{var P=Xt(),I=P.firstChild,H=I.nextSibling;return e.insert(I,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(H,C),P})()})]},children:C=>[(()=>{var P=Jr(),I=P.firstChild,H=I.firstChild,G=H.nextSibling;return e.insert(H,()=>C().name),e.insert(G,()=>C().id),P})(),(()=>{var P=Xr();return e.insert(P,()=>C().configDir),P})(),e.createComponent(Ct,{get profileId(){return C().id},directory:s,showWhenHealthy:!0})]})),_}})})}function jt(){const n=ne()?.directory;k(s=>{const[i,a]=o.createSignal(!1),[d,u]=o.createSignal(null),m=async b=>{a(!0);try{await ue(n,!0),await we(void 0,n,b)}finally{a(!1)}};queueMicrotask(()=>{m(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,D=async b=>{if(!d()){u(b);try{await yt(b,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{u(null)}}},v=async b=>{if(r.desktop)try{await r.desktop.reveal(b)||r.toast.show({title:"Profile folder does not exist on disk yet",description:b,variant:"default"})}catch(S){r.toast.show({title:"Could not reveal folder",description:F(S),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var b=st();return e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return i()},onClick:()=>{m(!0)},children:"Refresh"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{s.close(),$t()},children:"Add profile"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return s.close},children:"Done"}),null),b})()},get children(){var b=Zt();return e.insert(b,e.createComponent(o.Show,{get when(){return M()!==void 0},get fallback(){return(()=>{var S=en(),y=S.firstChild;return e.insert(S,e.createComponent(r.ui.Loader,{size:"small"}),y),S})()},get children(){return e.createComponent(o.Show,{get when(){return(M()??[]).length>0},get fallback(){return tn()},get children(){var S=Zr();return e.insert(S,e.createComponent(o.For,{get each(){return(M()??[]).map(y=>y.id)},children:y=>{const f=()=>bt(y),c=()=>Me(y)[0]()??f()?.auth,g=()=>Q(y)[0](),w=()=>_n(c()?.status),L=()=>Pn(f()?.source),q=()=>l()===y,B=()=>f()?.source==="config",N=()=>B()||f()?.removable===!1,Re=()=>{const E=g();return E?E.active||E.phase==="tty_required"||E.phase==="error"||E.phase==="timeout":!1};return e.createComponent(o.Show,{get when(){return f()},children:E=>(()=>{var V=rn(),Ce=V.firstChild,Z=Ce.firstChild,pe=Z.firstChild,me=pe.firstChild,$e=me.nextSibling,ge=$e.nextSibling,Se=ge.nextSibling,ie=pe.nextSibling,_=ie.firstChild,C=Z.nextSibling;return e.insert(me,()=>E().name),e.insert($e,()=>E().id),e.insert(ge,()=>w().label),e.insert(pe,e.createComponent(o.Show,{get when(){return L()},children:P=>(()=>{var I=tr();return e.insert(I,P),I})()}),Se),e.insert(Se,()=>or(E().autoCompactWindow)),e.insert(Z,e.createComponent(o.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var P=er();return e.insert(P,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),P}}),ie),e.insert(_,()=>E().configDir),e.insert(ie,e.createComponent(o.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${E().name}`},size:"small",variant:"ghost-muted",onClick:()=>{v(E().configDir)}})}})}}),null),e.insert(C,e.createComponent(r.ui.Button,{size:"small",get variant(){return q()?"neutral":"contrast"},get icon(){return q()?"check-small":void 0},get busy(){return d()===E().id},get disabled(){return q()||!r.screen.current()},onClick:()=>{D(E().id)},get children(){return q()?"In use":"Use"}}),null),e.insert(C,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!g()?.active},onClick:()=>{Le(E().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(C,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return N()},onClick:()=>gr(E(),n),children:"Remove"}),null),e.insert(V,e.createComponent(o.Show,{get when(){return N()},get children(){var P=er();return e.insert(P,()=>B()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),P}}),null),e.insert(V,e.createComponent(o.Show,{get when(){return Re()},get children(){return e.createComponent(Ct,{get profileId(){return E().id},directory:n})}}),null),e.effect(P=>{var I=q()?"true":"false",H=w().tone,G=E().configDir;return I!==P.e&&e.setAttribute(V,"data-active",P.e=I),H!==P.t&&e.setAttribute(ge,"data-tone",P.t=H),G!==P.a&&e.setAttribute(_,"title",P.a=G),P},{e:void 0,t:void 0,a:void 0}),V})()})}})),S}})}}),null),e.insert(b,e.createComponent(mr,{directory:n}),null),b}})})}function fr(t){const n=o.createUniqueId(),[s,i]=o.createSignal(null),[a,d]=o.createSignal(null),[u,m]=o.createSignal(!1),[l,D]=o.createSignal(null),[v,b]=o.createSignal(Date.now());let S=o.untrack(()=>{const p=t.screen.composer.model()?.providerID;return tt(p)?p:""});const y=()=>{const p=t.screen.composer.model()?.providerID;return tt(p)?(S=p,p):S},f=()=>t.session.id,c=()=>t.session.directory,g=()=>{const p=y();return p?mt(f(),p)[0]():void 0},w=()=>{const p=y();return p?ft(p)[0]():void 0},L=()=>{const p=y();return p?Mt(p)[0]():!1},q=()=>{const p=y();return p?Me(p)[0]():void 0},B=()=>{const p=y();return p?Q(p)[0]():void 0};o.createEffect(()=>{const p=f(),z=y(),T=c();z&&o.untrack(()=>{ue(T),rt(p,z,T,!0),we(z,T,!1),ze(z,T,!1).then(()=>{r.signal.aborted||b(Date.now())})})});const N=()=>g()?.mode??je()?.mode??"auto",Re=()=>lt.find(p=>p.id===N())??lt[1],E=()=>{const p=y();return p?bt(p):void 0},V=()=>{const p=y();return p?K(p,g()):"Claude"},Ce=()=>or(g()?.autoCompactWindow??E()?.autoCompactWindow),Z=()=>{const p=q()?.status;return p==="unauthenticated"||p==="expired"},pe=()=>{const p=g();return p?.busy?"busy":B()?.active||Z()?"warning":p?.lastError?"error":p?.connected?"connected":"idle"},me=()=>{const p=g();return p?.busy?"Running":B()?.active?"Signing in":Z()?"Sign in required":p?.lastError?"Error":p?.connected?"Connected":"Standby"},$e=()=>{const p=E()?.configDir,z=q()?.accountEmail;return`${V()} — ${me()}${z?` · ${z}`:""}${p?` (${p})`:""}`},ge=()=>l()??g()?.lastError??null,Se=()=>Z()||B()?.active?null:xn(w()?.credentialExpiresAt??q()?.credentialExpiresAt,v()),ie=async p=>{const z=y();if(!z||s()!==null||N()===p)return;const T=f(),ee=c();D(null),i(p);const fe=oe(T,z),Y=De(fe);try{const te=await h().setMode({sessionID:T,profileId:z,mode:p},R(ee));qe(T,z,te,Y),je()?.remember&&wt(ee)}catch(te){D(F(te))}finally{i(null)}},_=()=>g()?.chrome??!1,C=()=>g()?.codeModeEnabled??je()?.codeMode??!0,P=()=>g()?.relayedToolCount??0,I=async p=>{const z=y();if(!z||a()!==null||C()===p)return;const T=f(),ee=c();D(null),d(p);const fe=oe(T,z),Y=De(fe);try{const te=await h().setCodeMode({sessionID:T,profileId:z,enabled:p},R(ee));qe(T,z,te,Y),je()?.remember&&wt(ee)}catch(te){D(F(te))}finally{d(null)}},H=async()=>{const p=y();if(!p||u())return;const z=f(),T=c();D(null),m(!0);const ee=oe(z,p),fe=De(ee);try{const Y=await h().resetSession({sessionID:z,profileId:p},R(T));qe(z,p,Y,fe),r.toast.show({title:`${K(p,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){D(F(Y))}finally{m(!1)}},G=()=>{const p=y();!p||L()||ze(p,c(),!0).then(()=>{r.signal.aborted||b(Date.now())})},nt=`${n}-mode`,it=`${n}-mode-hint`,St=`${n}-codemode-hint`;return(()=>{var p=an(),z=p.firstChild,T=z.firstChild,ee=T.firstChild,fe=ee.nextSibling,Y=T.nextSibling,te=Y.firstChild,Be=z.nextSibling,Bt=Be.firstChild,vr=Bt.firstChild,xt=Bt.nextSibling,Tt=xt.nextSibling,kt=Be.nextSibling,Ot=kt.firstChild,br=Ot.nextSibling,Ft=kt.nextSibling,Nt=Ft.firstChild,yr=Nt.firstChild,at=yr.nextSibling,wr=at.firstChild,Cr=Nt.nextSibling,Ut=Ft.nextSibling,_t=Ut.firstChild;return e.insert(fe,V),e.insert(Y,e.createComponent(o.Show,{get when(){return q()?.subscriptionType},children:x=>(()=>{var A=tr();return e.insert(A,x),A})()}),te),e.insert(te,Ce),e.insert(p,e.createComponent(o.Show,{get when(){return y()},children:x=>e.createComponent(Ct,{get profileId(){return x()},get directory(){return c()}})}),Be),e.insert(p,e.createComponent(o.Show,{get when(){return ge()},children:x=>(()=>{var A=on(),O=A.firstChild,j=O.nextSibling;return e.insert(O,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(j,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),Be),e.insert(p,e.createComponent(o.Show,{get when(){return Se()},children:x=>(()=>{var A=sn(),O=A.firstChild,j=O.nextSibling;return e.insert(O,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(j,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),Be),e.setAttribute(vr,"id",nt),e.setAttribute(xt,"aria-labelledby",nt),e.insert(xt,e.createComponent(o.For,{each:lt,children:x=>{const A=()=>N()===x.id,O=()=>s()===x.id;return(()=>{var j=Jt(),ot=j.firstChild;return j.$$click=()=>{ie(x.id)},e.setAttribute(j,"aria-describedby",it),e.insert(ot,()=>x.label),e.insert(j,e.createComponent(o.Show,{get when(){return!O()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(o.Show,{get when(){return A()},get children(){var J=Yt();return e.insert(J,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),J}})}}),null),e.effect(J=>{var xe=A(),Te=s()!==null;return xe!==J.e&&e.setAttribute(j,"aria-pressed",J.e=xe),Te!==J.t&&(j.disabled=J.t=Te),J},{e:void 0,t:void 0}),j})()}})),e.setAttribute(Tt,"id",it),e.insert(Tt,()=>Re().detail),e.insert(Ot,e.createComponent(r.ui.Switch,{get label(){return e.memo(()=>!!(P()>0&&C()))()?`OpenCode tools (${P()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return C()},onChange:x=>{I(x)},get disabled(){return a()!==null}})),e.setAttribute(br,"id",St),e.insert(kt,e.createComponent(o.Show,{get when(){return _()},get children(){var x=nn(),A=x.firstChild;return e.insert(x,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"}),A),x}}),null),at.$$click=G,e.insert(at,e.createComponent(o.Show,{get when(){return L()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),wr),e.insert(Cr,e.createComponent(o.Show,{get when(){return w()},get fallback(){return(()=>{var x=rr();return e.insert(x,()=>L()?"Loading quota...":"Click Refresh to load quota."),x})()},children:x=>e.createComponent(o.Show,{get when(){return e.memo(()=>!x().error)()&&x().buckets.length>0},get fallback(){return(()=>{var A=rr();return e.insert(A,()=>x().error??"No quota data available."),A})()},get children(){return[e.createComponent(o.For,{get each(){return x().buckets},children:A=>{const O=Math.max(0,Math.min(100,Math.round(A.usedPercent))),j=Sn(O),ot=ct(A.resetLabel);return(()=>{var J=dn(),xe=J.firstChild,Te=xe.firstChild,Wt=Te.firstChild,$r=xe.nextSibling,Ht=$r.firstChild;return e.insert(Te,()=>A.label,Wt),e.insert(Wt,`${O}% used`),e.insert(xe,e.createComponent(o.Show,{when:ot,get children(){var Qt=cn();return e.insert(Qt,ot),Qt}}),null),e.setAttribute(Ht,"data-tone",j),e.setStyleProperty(Ht,"width",`${O}%`),J})()}}),e.createComponent(o.Show,{get when(){return x().activity.length>0},get children(){var A=ln();return e.insert(A,e.createComponent(o.For,{get each(){return x().activity},children:O=>(()=>{var j=un();return e.insert(j,()=>cr(O)),j})()})),A}})]}})})),e.insert(Ut,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return u()},class:"clm-action-btn",onClick:()=>{H()},children:"Reset session"}),_t),e.insert(_t,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),$t()},children:"Add profile"}),null),e.insert(_t,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),jt()},children:"Manage"}),null),e.effect(x=>{var A=$e(),O=pe(),j=L();return A!==x.e&&e.setAttribute(z,"title",x.e=A),O!==x.t&&e.setAttribute(ee,"data-state",x.t=O),j!==x.a&&(at.disabled=x.a=j),x},{e:void 0,t:void 0,a:void 0}),p})()}const hr=t=>{const[n]=o.untrack(()=>gt(t)),[s]=o.untrack(()=>ft(t)),i=n(),a=s(),d=!!(i&&i.windows.length>0);if(a&&!a.error&&a.buckets.length>0&&(!d||a.fetchedAt>=i.at))return{percent:Math.max(...a.buckets.map(u=>u.usedPercent)),lines:a.buckets.map(u=>{const m=ct(u.resetLabel);return`${u.label}: ${Math.round(u.usedPercent)}% used${m?`, ${m}`:""}`})};if(i&&i.windows.length>0)return{percent:Math.max(...i.windows.map(u=>u.usedPercent)),lines:i.windows.map(u=>{const m=$n[u.name]??u.name.replace(/_/g," "),l=u.resetLabel?ct(u.resetLabel):"";return`${m}: ${u.usedPercent}% used${l?`, ${l}`:""}`})}};r.add(he.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!tt(n))return;const s=t.session.id,i=t.session.directory,[a]=o.untrack(()=>mt(s,n)),[d]=o.untrack(()=>Me(n)),[u]=o.untrack(()=>Q(n));dr(s,n,i);const m=a(),l=d(),D=u(),v=m?.mode??je()?.mode??"auto",b=K(n,m),S=l?.status==="unauthenticated"||l?.status==="expired",y=hn[v];let f,c="Standby";m?.busy?(f="success",c="Running"):D?.active?(f="warning",c="Signing in..."):S?(f="warning",c="Sign in required"):m?.lastError?(f="danger",c="Error"):m?.connected&&(f="success",c="Connected");const g=`${b} — ${c}`,w=hr(n);if(!w)return{icon:"brain",label:y,title:g,tone:f};const L=Math.min(100,Math.max(0,Math.round(w.percent/Qe)*Qe)),q=w.percent>=90?"danger":w.percent>=75?"warning":void 0;return{icon:r.icons[`quota${L}`]??"brain",label:w.percent>=75?`${Math.round(w.percent)}% · ${y}`:y,title:`${g}
${w.lines.join(`
`)}`,tone:q??f}},menu:t=>fr(t)});const Rt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(tt(n))return n;const s=await ue(t)??M()??[];if(s.length!==0)return s.length===1?s[0].id:o.runWithOwner($,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:s.map(i=>({title:i.name,description:i.configDir,value:i.id}))}))};return r.add(he.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";$t(n||void 0)}})),r.add(he.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{jt()}})),r.add(he.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=ne();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await Rt(t.directory);if(!n)return;const s=oe(t.sessionID,n),i=De(s);try{const a=await h().resetSession({sessionID:t.sessionID,profileId:n},R(t.directory));qe(t.sessionID,n,a,i),r.toast.show({title:`${K(n,a)} session reset`,variant:"success"})}catch(a){r.toast.show({title:"Failed to reset Claude session",description:F(a),variant:"error"})}}})),r.add(he.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=ne(),n=await Rt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const s=K(n,void 0),i=r.toast.show({title:`Fetching ${s} quota...`,variant:"loading",persistent:!0});try{const a=await ze(n,t?.directory,!0);if(!a||r.signal.aborted)return;r.toast.show({title:a.error?`${s} quota error`:`${s} Quota & Resets`,description:kn(a),variant:a.error?"error":"default",duration:1e4})}catch(a){r.toast.show({title:`${s} quota error`,description:F(a),variant:"error"})}finally{i.dismiss()}}})),()=>{for(const t of Lt)try{t()}catch{}for(const t of ae.values())try{t.dismiss()}catch{}ae.clear(),de.clear(),ve.clear(),be.clear(),_e.clear(),Pe.clear(),Ke.clear(),Ve.clear(),Ge.clear(),le.clear(),dt.clear(),re.clear(),Je.clear(),pt.clear(),Ie.clear(),ye.clear(),ce.clear(),Xe.clear()}}});e.delegateEvents(["click"]);exports.default=Mn;
