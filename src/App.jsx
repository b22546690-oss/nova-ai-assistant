import React, { useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import { Send, Mic, Plus, Menu, Settings, Mail, MessageSquare, Sparkles, Volume2, Square, LogOut, Shield, X } from "lucide-react";

const starter = [{ role:"assistant", content:"Hello! I’m Nova, your personal AI assistant. Ask me anything, or use the microphone to talk." }];
export default function App() {
  const [messages,setMessages]=useState(starter), [text,setText]=useState(""), [busy,setBusy]=useState(false);
  const [panel,setPanel]=useState("chat"), [sidebar,setSidebar]=useState(false), [session,setSession]=useState(null);
  const [email,setEmail]=useState(""), [password,setPassword]=useState(""), [authMode,setAuthMode]=useState("login");
  const [notice,setNotice]=useState(""), [recording,setRecording]=useState(false), [voiceBusy,setVoiceBusy]=useState(false);
  const endRef=useRef(null), recognition=useRef(null);
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth"});},[messages,busy]);
  useEffect(()=>{ if(!supabase)return; supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>subscription.unsubscribe(); },[]);
  async function auth(e){e.preventDefault(); if(!supabase){setNotice("Add Supabase URL and anon key to your Vercel environment variables.");return;}
    const result=authMode==="login"?await supabase.auth.signInWithPassword({email,password}):await supabase.auth.signUp({email,password});
    setNotice(result.error?.message || (authMode==="login"?"Signed in.":"Check your email to confirm your account."));
  }
  async function sendMessage(value=text){const prompt=value.trim();if(!prompt||busy)return;if(!session){setNotice("Please sign in before using Nova AI.");setPanel("account");return;}setText("");setMessages(m=>[...m,{role:"user",content:prompt}]);setBusy(true);
    try{const token=session?.access_token;const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({message:prompt,history:messages.slice(-12).map(({role,content})=>({role,content}))})});
      const data=await r.json();if(!r.ok)throw new Error(data.error||"Request failed");setMessages(m=>[...m,{role:"assistant",content:data.text||"I couldn't produce a response."}]);
    }catch(e){setMessages(m=>[...m,{role:"assistant",content:`Sorry, something went wrong: ${e.message}`}]);}finally{setBusy(false);}
  }
  function startMic(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){setNotice("Speech recognition is not supported in this browser. Try Chrome.");return;}
    const rec=new SR();rec.lang="en-US";rec.interimResults=false;rec.onresult=e=>{const said=e.results[0][0].transcript;setText(said);sendMessage(said);};rec.onerror=()=>setNotice("Microphone recognition failed. Check microphone permission.");rec.onend=()=>setRecording(false);recognition.current=rec;setRecording(true);rec.start();}
  async function speak(text){if(!("speechSynthesis" in window)){setNotice("Speech output is unavailable in this browser.");return;}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=1;u.onstart=()=>setVoiceBusy(true);u.onend=()=>setVoiceBusy(false);speechSynthesis.speak(u);}
  async function emailDraft(){setPanel("email");setText("Write a professional email about: "); }
  return <div className="app">
    <aside className={`sidebar ${sidebar?"open":""}`}><div className="brand"><div className="brand-icon"><Sparkles size={20}/></div><span>nova<span className="muted">.ai</span></span><button className="icon mobile-close" onClick={()=>setSidebar(false)}><X/></button></div>
      <button className={`nav ${panel==="chat"?"active":""}`} onClick={()=>{setPanel("chat");setSidebar(false)}}><MessageSquare size={18}/> AI Chat</button>
      <button className={`nav ${panel==="email"?"active":""}`} onClick={emailDraft}><Mail size={18}/> Email Writer</button>
      <button className={`nav ${panel==="voice"?"active":""}`} onClick={()=>{setPanel("voice");setSidebar(false)}}><Mic size={18}/> Voice Assistant</button>
      <div className="side-bottom"><div className="profile"><div className="avatar">N</div><div><b>{session?.user?.email||"Guest session"}</b><small>{session?"Signed in":"Sign in for your account"}</small></div></div>
      {session?<button className="nav" onClick={()=>supabase.auth.signOut()}><LogOut size={17}/> Sign out</button>:<button className="nav" onClick={()=>setPanel("account")}><Settings size={17}/> Account</button>}
      <button className="nav" onClick={()=>setPanel("admin")}><Shield size={17}/> Admin</button></div>
    </aside>
    <main className="main"><header><button className="icon mobile-menu" onClick={()=>setSidebar(true)}><Menu/></button><div><div className="eyebrow">YOUR PERSONAL ASSISTANT</div><h1>{panel==="email"?"Email Writer":panel==="voice"?"Voice Assistant":panel==="admin"?"Admin Console":panel==="account"?"Your Account":"AI Assistant"}</h1></div><div className="online"><i/> AI Ready</div></header>
      {panel==="account"?<section className="auth-card"><Sparkles/><h2>{authMode==="login"?"Welcome back":"Create your account"}</h2><p>Sign in to sync your assistant history.</p><form onSubmit={auth}><input type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)} required/><input type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary full">{authMode==="login"?"Sign in":"Create account"}</button></form><button className="text-btn" onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"Create an account":"Already have an account? Sign in"}</button>{notice&&<p className="notice">{notice}</p>}</section>:
      panel==="admin"?<section className="admin-info"><div className="hero-orb"><Shield size={34}/></div><h2>Admin configuration</h2><p>API keys are managed securely through the protected backend. Configure your admin email, Supabase service role key and encryption secret in Vercel, then run the SQL setup from the project README.</p><div className="notice">Never place Gemini API keys in frontend code or VITE_ environment variables.</div></section>:
      <><div className="chat-area">{messages.map((m,i)=><div className={`message ${m.role}`} key={i}><div className="msg-avatar">{m.role==="assistant"?<Sparkles size={16}/>: "Y"}</div><div className="bubble"><div className="msg-label">{m.role==="assistant"?"NOVA":"YOU"}</div><div className="msg-content">{m.content}</div>{m.role==="assistant"&&<button className="speak" onClick={()=>speak(m.content)}><Volume2 size={14}/> Listen</button>}</div></div>)}{busy&&<div className="message assistant"><div className="msg-avatar"><Sparkles size={16}/></div><div className="bubble"><div className="dots"><i/><i/><i/></div></div></div>}<div ref={endRef}/></div>
      <div className="composer-wrap"><div className="suggestions"><button onClick={()=>{setPanel("email");setText("Draft a professional email about ");}}> <Mail size={14}/> Write an email</button><button onClick={()=>sendMessage("Give me three useful ideas to organize my day.")}><Sparkles size={14}/> Plan my day</button></div><div className="composer"><button className={`mic ${recording?"recording":""}`} onClick={startMic} title="Speak"><Mic size={19}/></button><textarea value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage();}}} placeholder={panel==="email"?"Describe the email you want to write...":"Message Nova..."} rows={1}/><button className="send" onClick={()=>sendMessage()} disabled={!text.trim()||busy}><Send size={18}/></button></div><div className="composer-note">Nova can make mistakes. Check important information.</div></div></>}
    </main>{notice&&panel!=="account"&&<div className="toast" onClick={()=>setNotice("")}>{notice} <X size={14}/></div>}
  </div>;
}