import React, { useState, useEffect, useCallback } from "react";
import { supabase, missingEnv } from "./supabase";
import { Trophy, Target, LogOut, Lock, Check, Crown, Medal, Settings, Calendar, Shield, RefreshCw } from "lucide-react";

/* ===== Helpers ===== */
const sign = (h, a) => (h > a ? 1 : h < a ? -1 : 0);

const matchPoints = (pred, m, cfg) => {
  if (!pred || m.result_home == null || m.result_away == null) return 0;
  if (pred.h === m.result_home && pred.a === m.result_away) return cfg.exact_points;
  if (sign(pred.h, pred.a) === sign(m.result_home, m.result_away)) return cfg.outcome_points;
  return 0;
};

const isLocked = (m, lockMinutes) => {
  if (m.locked) return true;
  if (m.result_home != null) return true;
  if (m.kickoff) {
    const t = new Date(m.kickoff).getTime();
    if (!isNaN(t) && Date.now() >= t - lockMinutes * 60000) return true;
  }
  return false;
};

const fmtDateTime = (iso) => {
  if (!iso) return "";
  try { return new Date(iso).toLocaleString([], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
  catch { return ""; }
};
const fmtDate = (iso) => {
  if (!iso) return "";
  try { return new Date(iso).toLocaleDateString(); } catch { return ""; }
};

/* ===== App ===== */
export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (missingEnv) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (missingEnv) return <ConfigError />;
  if (!authReady) return <Splash text="Cargando…" />;
  if (!session) return <Login />;
  return <Game session={session} />;
}

/* ===== Pantallas auxiliares ===== */
function Splash({ text }) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-emerald-400 animate-pulse flex items-center gap-3 text-lg font-semibold">
        <Trophy className="w-6 h-6" /> {text}
      </div>
    </div>
  );
}

function ConfigError() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4">
      <div className="max-w-md bg-slate-900 border border-amber-700/60 rounded-2xl p-6">
        <h1 className="text-lg font-bold text-amber-400 mb-2">Falta configurar la conexión</h1>
        <p className="text-sm text-slate-300">No se encontraron las variables <code className="text-emerald-400">VITE_SUPABASE_URL</code> y <code className="text-emerald-400">VITE_SUPABASE_ANON_KEY</code>. Cargalas en Vercel (Project Settings → Environment Variables) y volvé a desplegar. Están en la guía de instalación.</p>
      </div>
    </div>
  );
}

/* ===== Login / Registro ===== */
function Login() {
  const [mode, setMode] = useState("signin"); // signin | signup
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    setErr(""); setBusy(true);
    try {
      if (mode === "signup") {
        if (!name.trim()) { setErr("Ingresá tu nombre."); setBusy(false); return; }
        const { error } = await supabase.auth.signUp({
          email: email.trim(), password: pass,
          options: { data: { name: name.trim() } },
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (error) throw error;
      }
    } catch (e) {
      const m = String(e.message || e);
      if (/already registered/i.test(m)) setErr("Ese email ya tiene cuenta. Probá 'Ya tengo cuenta'.");
      else if (/Invalid login/i.test(m)) setErr("Email o contraseña incorrectos.");
      else if (/at least/i.test(m)) setErr("La contraseña debe tener al menos 6 caracteres.");
      else setErr(m);
    }
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-7">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500 mx-auto flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
            <Trophy className="w-9 h-9 text-slate-950" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">PRODE <span className="text-emerald-400">MUNDIAL</span></h1>
          <p className="text-slate-400 text-sm mt-1">Pronosticá, sumá puntos y ganale a tus compañeros.</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex gap-1 mb-4 bg-slate-950 rounded-xl p-1">
            <button onClick={() => { setMode("signin"); setErr(""); }}
              className={`flex-1 py-2 rounded-lg text-sm font-bold ${mode === "signin" ? "bg-emerald-500 text-slate-950" : "text-slate-400"}`}>Ya tengo cuenta</button>
            <button onClick={() => { setMode("signup"); setErr(""); }}
              className={`flex-1 py-2 rounded-lg text-sm font-bold ${mode === "signup" ? "bg-emerald-500 text-slate-950" : "text-slate-400"}`}>Crear cuenta</button>
          </div>

          {mode === "signup" && (
            <Field label="Tu nombre" value={name} onChange={setName} placeholder="Ej: Juan Pérez" />
          )}
          <Field label="Email" type="email" value={email} onChange={setEmail} placeholder="tu@email.com" />
          <Field label="Contraseña" type="password" value={pass} onChange={setPass} placeholder="Mínimo 6 caracteres"
            onEnter={submit} />

          {err && <p className="text-red-400 text-xs mt-2">{err}</p>}

          <button disabled={busy || !email.trim() || !pass} onClick={submit}
            className="w-full mt-4 bg-emerald-500 disabled:opacity-40 text-slate-950 font-bold rounded-xl py-2.5 hover:bg-emerald-400 transition-colors">
            {busy ? "Un momento…" : (mode === "signup" ? "Crear cuenta y entrar" : "Entrar")}
          </button>
        </div>
        <p className="text-center text-[11px] text-slate-600 mt-4">Tus pronósticos son privados hasta que cierra cada partido.</p>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", placeholder, onEnter }) {
  return (
    <div className="mb-3">
      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{label}</label>
      <input type={type} value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && onEnter) onEnter(); }}
        className="w-full mt-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500" />
    </div>
  );
}

/* ===== Juego (con sesión) ===== */
function Game({ session }) {
  const uid = session.user.id;
  const [profile, setProfile] = useState(null);
  const [config, setConfig] = useState({ exact_points: 5, outcome_points: 3, lock_minutes: 60 });
  const [matches, setMatches] = useState([]);
  const [myPreds, setMyPreds] = useState({});
  const [board, setBoard] = useState([]);
  const [tab, setTab] = useState("predict");
  const [loading, setLoading] = useState(true);

  const loadBoard = useCallback(async () => {
    const { data } = await supabase.rpc("get_leaderboard");
    if (data) setBoard(data);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [{ data: prof }, { data: cfg }, { data: ms }, { data: preds }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("config").select("*").eq("id", 1).maybeSingle(),
      supabase.from("matches").select("*").order("ordering"),
      supabase.from("predictions").select("*").eq("user_id", uid),
    ]);
    setProfile(prof || { id: uid, name: "", is_admin: false });
    if (cfg) setConfig(cfg);
    if (ms) setMatches(ms);
    const pm = {};
    (preds || []).forEach((p) => { pm[p.match_id] = { h: p.pred_home, a: p.pred_away }; });
    setMyPreds(pm);
    await loadBoard();
    setLoading(false);
  }, [uid, loadBoard]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const savePred = async (matchId, h, a) => {
    const { error } = await supabase.from("predictions").upsert({
      user_id: uid, match_id: matchId, pred_home: h, pred_away: a, updated_at: new Date().toISOString(),
    });
    if (error) return { ok: false, msg: "No se pudo guardar: el partido ya cerró." };
    setMyPreds((prev) => ({ ...prev, [matchId]: { h, a } }));
    return { ok: true };
  };

  if (loading || !profile) return <Splash text="Cargando el prode…" />;
  if (!profile.name) return <SetName uid={uid} onDone={loadAll} />;

  const isAdmin = profile.is_admin;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/40 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h1 className="font-extrabold tracking-tight leading-none text-lg">PRODE <span className="text-emerald-400">MUNDIAL</span></h1>
              <p className="text-[11px] text-slate-400 leading-none mt-0.5">Hola, {profile.name}</p>
            </div>
          </div>
          <button onClick={() => supabase.auth.signOut()} className="text-slate-400 hover:text-slate-200 flex items-center gap-1 text-sm">
            <LogOut className="w-4 h-4" /> Salir
          </button>
        </div>
        <div className="max-w-3xl mx-auto px-4 flex gap-1">
          <TabBtn active={tab === "predict"} onClick={() => setTab("predict")} icon={<Target className="w-4 h-4" />} label="Pronósticos" />
          <TabBtn active={tab === "table"} onClick={() => setTab("table")} icon={<Crown className="w-4 h-4" />} label="Tabla" />
          {isAdmin && <TabBtn active={tab === "admin"} onClick={() => setTab("admin")} icon={<Settings className="w-4 h-4" />} label="Admin" />}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-5 pb-24">
        {tab === "predict" && <Predict matches={matches} myPreds={myPreds} cfg={config} onSave={savePred} />}
        {tab === "table" && <Table board={board} cfg={config} meId={uid} matches={matches} onRefresh={loadBoard} />}
        {tab === "admin" && isAdmin && <Admin matches={matches} cfg={config} onReload={loadAll} />}
      </main>
    </div>
  );
}

function SetName({ uid, onDone }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    await supabase.from("profiles").update({ name: name.trim() }).eq("id", uid);
    await onDone();
  };
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h1 className="font-bold mb-1">¿Cómo te mostramos en la tabla?</h1>
        <p className="text-sm text-slate-400 mb-3">Elegí el nombre con el que vas a competir.</p>
        <Field label="Tu nombre" value={name} onChange={setName} placeholder="Ej: Juan Pérez" onEnter={save} />
        <button disabled={busy || !name.trim()} onClick={save}
          className="w-full mt-2 bg-emerald-500 disabled:opacity-40 text-slate-950 font-bold rounded-xl py-2.5 hover:bg-emerald-400">Listo</button>
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${active ? "border-emerald-400 text-emerald-400" : "border-transparent text-slate-400 hover:text-slate-200"}`}>
      {icon} {label}
    </button>
  );
}

/* ===== Pronósticos ===== */
function Predict({ matches, myPreds, cfg, onSave }) {
  const ready = matches.filter((m) => m.home && m.away);
  const open = ready.filter((m) => !isLocked(m, cfg.lock_minutes));
  const closed = ready.filter((m) => isLocked(m, cfg.lock_minutes));
  const pending = matches.filter((m) => !m.home || !m.away);

  return (
    <div className="space-y-6">
      <div className="bg-emerald-950/40 border border-emerald-800/50 rounded-xl px-4 py-3 text-sm text-emerald-200 flex items-start gap-2">
        <Target className="w-4 h-4 mt-0.5 shrink-0" />
        <span>Resultado exacto = <b>{cfg.exact_points} pts</b> · Acertar ganador o empate = <b>{cfg.outcome_points} pts</b>. Podés cargar o editar hasta {cfg.lock_minutes} min antes de cada partido.</span>
      </div>

      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Próximos partidos</h2>
        {open.length === 0 && <Empty text="No hay partidos abiertos para pronosticar." />}
        <div className="space-y-2.5">
          {open.map((m) => <PredictCard key={m.id} m={m} pred={myPreds[m.id]} onSave={onSave} />)}
        </div>
      </section>

      {closed.length > 0 && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Cerrados / jugados</h2>
          <div className="space-y-2.5">
            {closed.map((m) => <ClosedCard key={m.id} m={m} pred={myPreds[m.id]} cfg={cfg} />)}
          </div>
        </section>
      )}

      {pending.length > 0 && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> A definir (eliminatorias)</h2>
          <div className="space-y-2.5">
            {pending.map((m) => (
              <div key={m.id} className="bg-slate-900/40 border border-dashed border-slate-700 rounded-xl p-3.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-300">{m.phase}</span>
                <span className="text-[11px] text-slate-500">{fmtDate(m.kickoff)} · equipos por definir</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PredictCard({ m, pred, onSave }) {
  const [h, setH] = useState(pred ? String(pred.h) : "");
  const [a, setA] = useState(pred ? String(pred.a) : "");
  const [state, setState] = useState("idle"); // idle | saved | error
  const [msg, setMsg] = useState("");
  const canSave = h !== "" && a !== "" && Number(h) >= 0 && Number(a) >= 0;

  const save = async () => {
    const r = await onSave(m.id, Number(h), Number(a));
    if (r.ok) { setState("saved"); setMsg(""); }
    else { setState("error"); setMsg(r.msg); }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
      <div className="text-[11px] text-slate-500 mb-2">{m.phase}{m.kickoff ? " · " + fmtDateTime(m.kickoff) : ""}{m.venue ? " · " + m.venue : ""}</div>
      <div className="flex items-center justify-between gap-2">
        <span className="flex-1 text-right font-semibold truncate">{m.home}</span>
        <input value={h} onChange={(e) => { setH(e.target.value.replace(/\D/g, "")); setState("idle"); }}
          inputMode="numeric" className="w-11 text-center bg-slate-950 border border-slate-700 rounded-lg py-1.5 font-bold focus:outline-none focus:border-emerald-500" />
        <span className="text-slate-600 font-bold">-</span>
        <input value={a} onChange={(e) => { setA(e.target.value.replace(/\D/g, "")); setState("idle"); }}
          inputMode="numeric" className="w-11 text-center bg-slate-950 border border-slate-700 rounded-lg py-1.5 font-bold focus:outline-none focus:border-emerald-500" />
        <span className="flex-1 text-left font-semibold truncate">{m.away}</span>
      </div>
      <button disabled={!canSave} onClick={save}
        className={`w-full mt-3 rounded-lg py-1.5 text-sm font-bold transition-colors ${state === "saved" ? "bg-emerald-900 text-emerald-300" : "bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40"}`}>
        {state === "saved" ? <span className="flex items-center justify-center gap-1"><Check className="w-4 h-4" /> Guardado</span> : (pred ? "Actualizar pronóstico" : "Guardar pronóstico")}
      </button>
      {state === "error" && <p className="text-red-400 text-xs mt-1.5 text-center">{msg}</p>}
    </div>
  );
}

function ClosedCard({ m, pred, cfg }) {
  const hasResult = m.result_home != null;
  const got = matchPoints(pred, m, cfg);
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5">
      <div className="text-[11px] text-slate-500 mb-2 flex items-center justify-between">
        <span>{m.phase}</span>
        {hasResult && (got > 0
          ? <span className="text-emerald-400 font-bold">+{got} pts</span>
          : <span className="text-slate-600">{pred ? "0 pts" : "sin pronóstico"}</span>)}
        {!hasResult && <span className="text-amber-400/80">cerrado</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="flex-1 text-right font-semibold truncate">{m.home}</span>
        <div className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 font-extrabold tabular-nums">
          {hasResult ? `${m.result_home} - ${m.result_away}` : "vs"}
        </div>
        <span className="flex-1 text-left font-semibold truncate">{m.away}</span>
      </div>
      {pred && <div className="text-center text-[11px] text-slate-500 mt-2">Tu pronóstico: {pred.h} - {pred.a}</div>}
    </div>
  );
}

/* ===== Tabla ===== */
function Table({ board, cfg, meId, matches, onRefresh }) {
  const played = matches.filter((m) => m.result_home != null).length;
  const medal = (i) => i === 0 ? "text-yellow-400" : i === 1 ? "text-slate-300" : i === 2 ? "text-amber-600" : "text-slate-600";
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-slate-400">{played} partido{played === 1 ? "" : "s"} con resultado.</div>
        <button onClick={onRefresh} className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" /> Actualizar</button>
      </div>
      {board.length === 0 && <Empty text="Todavía no hay jugadores." />}
      <div className="space-y-1.5">
        {board.map((p, i) => (
          <div key={p.user_id} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 border ${p.user_id === meId ? "bg-emerald-950/40 border-emerald-700" : "bg-slate-900 border-slate-800"}`}>
            <div className={`w-7 text-center font-extrabold ${medal(i)}`}>
              {i < 3 ? <Medal className={`w-5 h-5 mx-auto ${medal(i)}`} /> : i + 1}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold truncate">{p.name}{p.user_id === meId && <span className="text-emerald-400 text-xs font-normal"> · vos</span>}</div>
              <div className="text-[11px] text-slate-500">{p.exact_count} exactos · {p.hits} aciertos</div>
            </div>
            <div className="text-right">
              <div className="text-xl font-extrabold tabular-nums text-emerald-400">{p.points}</div>
              <div className="text-[10px] text-slate-500 uppercase">pts</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ===== Admin ===== */
function Admin({ matches, cfg, onReload }) {
  const [local, setLocal] = useState(cfg);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setLocal(cfg); }, [cfg]);

  const phases = Array.from(new Set(matches.map((m) => m.phase)));
  const shown = filter ? matches.filter((m) => m.phase === filter) : matches;

  const saveConfig = async () => {
    setBusy(true);
    await supabase.from("config").update({
      exact_points: Number(local.exact_points), outcome_points: Number(local.outcome_points), lock_minutes: Number(local.lock_minutes),
    }).eq("id", 1);
    await onReload(); setBusy(false);
  };

  const setResult = async (id, h, a) => {
    await supabase.from("matches").update({
      result_home: h === "" ? null : Number(h), result_away: a === "" ? null : Number(a),
    }).eq("id", id);
    await onReload();
  };
  const setTeams = async (id, home, away) => {
    await supabase.from("matches").update({ home: home.trim(), away: away.trim() }).eq("id", id);
    await onReload();
  };
  const toggleLock = async (m) => { await supabase.from("matches").update({ locked: !m.locked }).eq("id", m.id); await onReload(); };

  return (
    <div className="space-y-6">
      <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl px-4 py-3 text-xs text-emerald-200/90 flex items-start gap-2">
        <Shield className="w-4 h-4 mt-0.5 shrink-0" /> Panel de administración. Lo que cargues acá lo ven todos los jugadores.
      </div>

      <section className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h3 className="font-bold mb-3 flex items-center gap-2"><Target className="w-4 h-4 text-emerald-400" /> Reglas</h3>
        <div className="grid grid-cols-3 gap-3">
          <label className="text-xs">Exacto (pts)
            <input type="number" value={local.exact_points} onChange={(e) => setLocal({ ...local, exact_points: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm" /></label>
          <label className="text-xs">Ganador/empate
            <input type="number" value={local.outcome_points} onChange={(e) => setLocal({ ...local, outcome_points: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm" /></label>
          <label className="text-xs">Cierre (min antes)
            <input type="number" value={local.lock_minutes} onChange={(e) => setLocal({ ...local, lock_minutes: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm" /></label>
        </div>
        <button disabled={busy} onClick={saveConfig} className="mt-3 bg-emerald-500 text-slate-950 font-bold rounded-lg px-4 py-1.5 text-sm hover:bg-emerald-400 disabled:opacity-40">Guardar reglas</button>
      </section>

      <section>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="font-bold flex items-center gap-2"><Calendar className="w-4 h-4 text-emerald-400" /> Partidos ({matches.length})</h3>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-sm text-slate-300 max-w-[55%]">
            <option value="">Todas las fases</option>
            {phases.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          {shown.map((m) => <AdminRow key={m.id} m={m} onResult={setResult} onTeams={setTeams} onToggleLock={toggleLock} />)}
        </div>
      </section>
    </div>
  );
}

function AdminRow({ m, onResult, onTeams, onToggleLock }) {
  const [h, setH] = useState(m.result_home != null ? String(m.result_home) : "");
  const [a, setA] = useState(m.result_away != null ? String(m.result_away) : "");
  const [home, setHome] = useState(m.home || "");
  const [away, setAway] = useState(m.away || "");
  const needTeams = !m.home || !m.away;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
        <span>{m.phase}{m.kickoff ? " · " + fmtDateTime(m.kickoff) : ""}</span>
        <button onClick={() => onToggleLock(m)} className={`flex items-center gap-1 ${m.locked ? "text-amber-400" : "text-slate-500 hover:text-slate-300"}`}>
          <Lock className="w-3 h-3" /> {m.locked ? "cerrado" : "abierto"}
        </button>
      </div>

      {needTeams ? (
        <div className="space-y-2">
          <div className="text-[11px] text-amber-400">Equipos a definir — cargá el cruce:</div>
          <div className="flex items-center gap-2">
            <input value={home} onChange={(e) => setHome(e.target.value)} placeholder="Local" className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-sm" />
            <span className="text-slate-600">-</span>
            <input value={away} onChange={(e) => setAway(e.target.value)} placeholder="Visitante" className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-sm" />
          </div>
          <button onClick={() => onTeams(m.id, home, away)} disabled={!home.trim() || !away.trim()}
            className="w-full bg-emerald-500 disabled:opacity-40 text-slate-950 rounded-lg py-1.5 text-xs font-bold hover:bg-emerald-400">Guardar equipos</button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <span className="flex-1 text-right text-sm font-semibold truncate">{m.home}</span>
            <input value={h} onChange={(e) => setH(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="w-10 text-center bg-slate-950 border border-slate-700 rounded-lg py-1 font-bold" />
            <span className="text-slate-600">-</span>
            <input value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="w-10 text-center bg-slate-950 border border-slate-700 rounded-lg py-1 font-bold" />
            <span className="flex-1 text-left text-sm font-semibold truncate">{m.away}</span>
          </div>
          <button onClick={() => onResult(m.id, h, a)} className="w-full mt-2.5 bg-slate-800 hover:bg-slate-700 rounded-lg py-1.5 text-xs font-bold text-emerald-300">
            Guardar resultado
          </button>
        </>
      )}
    </div>
  );
}

function Empty({ text }) {
  return <div className="text-center text-slate-500 text-sm py-8 border border-dashed border-slate-800 rounded-xl">{text}</div>;
}
