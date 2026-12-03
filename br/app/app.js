/* App Colheita Abençoada — acesso pago pela Payt (30 dias por pagamento; mensal quando a Payt liberar planos) · estrutura do Ela Ora (Milena Peclat), sem IA.
   Fluxo do método dela: entrar (e-mail da assinatura) → quiz → "preparando" → diagnóstico → app com abas.
   Abas: Hoje · Jornada (30 dias + Ano de Colheita, 1 dia liberado por dia) · Colheita (pedidos) · Orar (30 orações) · Bíblia.
   Dados só no aparelho (localStorage). O Worker colheita-app só responde se o e-mail tem assinatura ativa. */
(() => {
  const C = window.CONTEUDO, A = C.assinatura;
  const CHAVE = "colheita:v1";
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const qs = new URLSearchParams(location.search);
  const raiz = document.getElementById("app");
  if (LOCAL && qs.get("api")) A.api = qs.get("api"); // teste no PC: ?api=http://127.0.0.1:8790
  const DIA = 864e5;

  // ---------- dados ----------
  const PADRAO = () => ({ conta: null, quizFeito: false, qi: 0, resp: {}, perfil: { nome: "", letra: "normal", horario: "manha" },
    plano: { feitos: {}, escritos: {}, passos: {}, checkins: {}, carta: "" }, ano: { inicio: null, feitos: {}, escritos: {} },
    momentos: [], pedidos: [], aba: "hoje", lembrete: null, lembreteHoras: false, horas: {}, instalarFechado: false, biblia: null });
  let D;
  try { D = Object.assign(PADRAO(), JSON.parse(localStorage.getItem(CHAVE) || "{}")); } catch { D = PADRAO(); }
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(D)); } catch {} };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const chaveData = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hojeK = () => chaveData(new Date());
  const dataDe = (k) => new Date(k + "T12:00:00");
  const diasEntre = (a, b) => Math.round((dataDe(b) - dataDe(a)) / DIA);
  const somaDias = (k, n) => { const d = dataDe(k); d.setDate(d.getDate() + n); return chaveData(d); };
  const fmt = (k) => dataDe(k).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const nome = () => (D.perfil.nome || "").trim().split(/\s+/)[0] || "";
  const comNome = (s) => s.replace(/, \{nome\}/g, nome() ? ", " + nome() : "");
  const uid = () => Math.random().toString(36).slice(2, 9);
  function setPath(obj, path, val) { const p = path.split("."); let o = obj; p.slice(0, -1).forEach((k) => { if (typeof o[k] !== "object" || o[k] === null) o[k] = {}; o = o[k]; }); o[p[p.length - 1]] = val; }
  function aplicarLetra() { document.documentElement.className = D.perfil.letra === "normal" ? "" : "letra-" + D.perfil.letra; }

  // ---------- assinatura ----------
  if (LOCAL && qs.has("demo")) { D.conta = { email: "demonstracao@teste", ate: Date.now() + 30 * DIA, conferido: Date.now(), demo: true }; salvar(); }
  async function conferir(email) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 12000);
    try {
      const r = await fetch(A.api + "/api/acesso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }), signal: ctrl.signal });
      return await r.json();
    } catch { return { erro: "rede" }; } finally { clearTimeout(t); }
  }
  function situacao() {
    if (!D.conta) return "sem";
    if (Date.now() <= D.conta.ate) return "ok";
    if (Date.now() <= D.conta.ate + 3 * DIA && !navigator.onLine) return "ok"; // sem internet: 3 dias de folga
    return "inativa";
  }
  async function reconferir(forcar) {
    if (!D.conta || D.conta.demo || !navigator.onLine) return;
    if (!forcar && Date.now() - (D.conta.conferido || 0) < 6 * 36e5) return;
    const r = await conferir(D.conta.email);
    if (r.erro) return;
    if (r.ok) { D.conta.ate = r.ate; D.conta.conferido = Date.now(); salvar(); if (forcar) render(); return; }
    D.conta.ate = Math.min(D.conta.ate, Date.now() - 1); D.conta.conferido = Date.now(); salvar(); render();
  }

  // ---------- utilidades de tela ----------
  let vistas = []; // telas por cima das abas (com o botão voltar do celular funcionando)
  function abrir(v) { vistas.push(v); history.pushState({ n: vistas.length }, ""); render(); window.scrollTo(0, 0); }
  function voltar() { if (vistas.length) history.back(); }
  window.addEventListener("popstate", () => { if (vistas.length) { vistas.pop(); pararVoz(); render(); } });
  function aviso(msg) { document.querySelector(".aviso")?.remove(); const d = document.createElement("div"); d.className = "aviso"; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
  function confete() { const c = document.createElement("div"); c.className = "confete"; const e = ["🌾", "✨", "🌱", "🙏", "🌻"]; for (let i = 0; i < 26; i++) { const x = document.createElement("i"); x.textContent = e[i % e.length]; x.style.left = Math.random() * 100 + "%"; x.style.animationDelay = Math.random() * 0.6 + "s"; c.appendChild(x); } document.body.appendChild(c); setTimeout(() => c.remove(), 3200); if (navigator.vibrate) navigator.vibrate([20, 40, 20]); }
  function folha(html) { fecharFolha(); const d = document.createElement("div"); d.className = "folha"; d.id = "folha"; d.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; d.addEventListener("click", (e) => { if (e.target === d) fecharFolha(); }); document.body.appendChild(d); d.querySelector("textarea,input")?.focus(); }
  function fecharFolha() { document.getElementById("folha")?.remove(); }
  const cab = (titulo, sub) => `<div class="cab"><div>${sub ? `<div class="sub">${sub}</div>` : ""}<h1>${titulo}</h1></div><button class="icone-btn" data-a="ajustes" aria-label="Ajustes">⚙️</button></div>`;
  const cabVoltar = (titulo) => `<div class="cab"><button class="voltar" data-a="voltar" aria-label="Voltar">‹</button><div style="flex:1;text-align:right" class="sub">${titulo}</div></div>`;
  const ouvirBtn = (texto) => ("speechSynthesis" in window ? `<button class="pill ouvir" data-a="ouvir" data-t="${esc(texto)}">🔊 Ouvir</button>` : "");
  const zap = () => `https://wa.me/${C.suporte.zap}?text=${encodeURIComponent("Olá! Preciso de ajuda com o App Colheita Abençoada.")}`;

  // ---------- voz (o celular lê em voz alta) ----------
  let vozBtn = null;
  function pararVoz() { try { speechSynthesis.cancel(); } catch {} vozBtn?.classList.remove("on"); vozBtn = null; }
  function ouvir(btn, texto) {
    if (vozBtn === btn) return pararVoz();
    pararVoz(); const u = new SpeechSynthesisUtterance(texto); u.lang = "pt-BR"; u.rate = 0.92;
    const v = speechSynthesis.getVoices().find((x) => /pt[-_]BR/i.test(x.lang)); if (v) u.voice = v;
    u.onend = () => { btn.classList.remove("on"); if (vozBtn === btn) vozBtn = null; };
    vozBtn = btn; btn.classList.add("on"); speechSynthesis.speak(u);
  }

  // ---------- imagem pra compartilhar (status do WhatsApp) ----------
  function quebrar(ctx, txt, larg) { const linhas = []; let l = ""; for (const p of txt.split(" ")) { if (ctx.measureText(l + p).width > larg && l) { linhas.push(l.trim()); l = ""; } l += p + " "; } if (l.trim()) linhas.push(l.trim()); return linhas; }
  async function compartilhar({ rotulo, texto, ref, arquivo }) {
    const img = new Image(); img.src = "img/jesus.jpg"; await img.decode().catch(() => {});
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1920; const x = c.getContext("2d");
    x.fillStyle = "#0d0b12"; x.fillRect(0, 0, 1080, 1920); if (img.naturalWidth) x.drawImage(img, 0, 0, 1080, 1920);
    const g = x.createLinearGradient(0, 700, 0, 1920); g.addColorStop(0, "rgba(13,11,18,0)"); g.addColorStop(0.35, "rgba(13,11,18,.85)"); g.addColorStop(1, "rgba(13,11,18,1)"); x.fillStyle = g; x.fillRect(0, 700, 1080, 1220);
    x.textAlign = "center"; let tam = 60, linhas;
    do { x.font = `italic ${tam}px Georgia, serif`; linhas = quebrar(x, "“" + texto + "”", 900); tam -= 4; } while (linhas.length * tam * 1.35 > 620 && tam > 34);
    tam += 4; let y = 1690 - linhas.length * tam * 1.35 - 60;
    x.fillStyle = "#e8c36a"; x.font = "bold 34px system-ui, sans-serif"; x.fillText(rotulo.toUpperCase(), 540, y - 30);
    x.fillStyle = "#fff7e6"; x.font = `italic ${tam}px Georgia, serif`; linhas.forEach((l) => { y += tam * 1.35; x.fillText(l, 540, y); });
    if (ref) { x.fillStyle = "#e8c36a"; x.font = "bold 48px Georgia, serif"; x.fillText(ref, 540, y + 90); }
    x.fillStyle = "rgba(255,247,230,.75)"; x.font = "34px Georgia, serif"; x.fillText("🌾 Colheita Abençoada", 540, 1860);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
    const f = new File([blob], arquivo, { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = arquivo; a.click(); aviso("Imagem salva no celular. Agora é só postar no status.");
  }

  // ---------- sequência ----------
  function marcaMomento() { const k = hojeK(); if (!D.momentos.includes(k)) { D.momentos.push(k); D.momentos = D.momentos.slice(-400); } salvar(); }
  function sequencia() { let n = 0, k = hojeK(); if (!D.momentos.includes(k)) k = somaDias(k, -1); while (D.momentos.includes(k)) { n++; k = somaDias(k, -1); } return n; }

  // ---------- jornada e ano ----------
  const DIAS = C.plano.dias, ANO = C.ano.flatMap((m) => m.dias.map((d, i) => ({ ...d, mes: m.n, tema: m.tema, iMes: i, intro: i === 0 ? m.intro : "", oracaoMes: i === 0 ? m.oracao : "" })));
  const jornadaAtual = () => { for (let n = 1; n <= 30; n++) if (!D.plano.feitos[n]) return n; return null; };
  const feitoHojeJornada = () => Object.values(D.plano.feitos).includes(hojeK());
  const anoLiberado = () => (D.ano.inicio ? Math.max(0, Math.min(365, diasEntre(D.ano.inicio, hojeK()) + 1)) : 0);
  const anoAtual = () => { const lib = anoLiberado(); for (let k = 1; k <= lib; k++) if (!D.ano.feitos[k]) return k; return null; };
  function momentoDeHoje() {
    const n = jornadaAtual();
    if (n) return { tipo: "dia", n, feito: feitoHojeJornada() && n > 1, d: DIAS[n - 1] };
    if (!D.ano.inicio) { D.ano.inicio = hojeK(); salvar(); }
    const k = anoAtual();
    if (k) return { tipo: "ano", k, d: ANO[k - 1] };
    const lib = anoLiberado();
    return { tipo: "ano", k: Math.min(365, lib + 1), d: ANO[Math.min(364, lib)], feito: true, fimAno: lib >= 365 };
  }
  const SEMENTES = [
    { v: "paz", em: "🕊️", t: "Paz no coração", tema: "noite" }, { v: "familia", em: "🏠", t: "Minha família", tema: "familia" },
    { v: "saude", em: "❤️‍🩹", t: "Saúde", tema: "saude" }, { v: "sustento", em: "💼", t: "Trabalho e sustento", tema: "trabalho" },
    { v: "perdao", em: "🤍", t: "Perdão e recomeço", tema: "perdao" }, { v: "fe", em: "🔥", t: "Uma fé mais forte", tema: "desanimo" },
    { v: "proposito", em: "🧭", t: "Direção para a minha vida", tema: "decisao" }, { v: "ansiedade", em: "😮‍💨", t: "Livramento da ansiedade", tema: "ansiedade" },
  ];
  function oracaoParaAgora() {
    const h = new Date().getHours();
    if (h < 10) return { t: "manha", i: 0 }; if (h >= 21 || h < 4) return { t: "noite", i: h >= 23 || h < 4 ? 1 : 0 };
    const s = SEMENTES.find((x) => (D.resp.sementes || []).includes(x.v)); const dia = new Date().getDate();
    return s ? { t: s.tema, i: dia % 2 } : { t: C.temas[dia % C.temas.length].id, i: 0 };
  }
  const tema = (id) => C.temas.find((t) => t.id === id);

  // ---------- orações nas horas do dia (9h, 12h, 15h, 21h; uma oração por dia da semana) ----------
  const H = C.horas || [];
  const DIAS_SEM = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const horaDoMomento = () => { const h = new Date().getHours(); let i = -1; H.forEach((x, j) => { if (h >= x.h) i = j; }); return i; }; // -1 = antes da 1ª
  const horasFeitas = () => (D.horas && D.horas[hojeK()]) || [];
  const pilulasHoras = (ativa, troca) => `<div class="hora-linha">${H.map((x, j) => { const ok = horasFeitas().includes(x.h); return `<button class="pill hora-pill ${ok ? "ok" : j === ativa ? "on" : ""}" data-a="hora" data-i="${j}" ${troca ? 'data-troca="1"' : ""} aria-label="Oração das ${x.h}h${ok ? ", feita" : ""}">${ok ? "✓" : x.emo} ${x.h}h</button>`; }).join("")}</div>`;
  function cardHoras() {
    if (!H.length) return "";
    const i = horaDoMomento(), feitas = horasFeitas(); let corpo;
    if (i < 0) corpo = `<p class="sub">A primeira oração chega às ${H[0].h}h, no ${H[0].nome.toLowerCase()}.</p><button class="btn sec" data-a="hora" data-i="0">Ler a oração das ${H[0].h}h</button>`;
    else if (!feitas.includes(H[i].h)) corpo = `<h3>${H[i].emo} ${H[i].h}h · ${esc(H[i].tema)}</h3><button class="btn" data-a="hora" data-i="${i}">Orar a oração das ${H[i].h}h</button>`;
    else { const prox = H[i + 1]; corpo = `<p class="sub">✅ Oração das ${H[i].h}h feita.${prox ? ` A próxima é às ${prox.h}h (${prox.nome.toLowerCase()}).` : " Você orou nas horas de hoje. Amanhã tem mais."}</p>`; }
    return `<div class="card horas"><span class="rotulo">🕘 Orações nas horas do dia</span>${pilulasHoras(i, false)}${corpo}${!D.lembreteHoras ? `<button class="link" data-a="lembreteHoras">⏰ Receber o aviso nos ${H.length} horários</button>` : ""}</div>`;
  }

  // ---------- telas: entrar / assinatura ----------
  function telaEntrar(msg) {
    raiz.innerHTML = `<div class="tela sem-abas"><div class="capa-topo" style="background-image:url(img/jesus.jpg)"></div>
      <span class="rotulo centro">App Colheita Abençoada</span><h1 class="centro">Seu momento com Deus, todo dia</h1>
      <p class="sub centro">Entre com o e-mail que você usou na compra do app.</p>
      <form data-form="entrar"><div class="campo"><label for="em">Seu e-mail</label><input id="em" type="email" inputmode="email" autocomplete="email" required placeholder="seuemail@exemplo.com" value="${esc(D.conta?.email || "")}"></div>
      <button class="btn" type="submit">Entrar</button></form>
      <p class="sub centro" data-msg style="margin-top:.8rem">${msg || ""}</p>
      ${A.checkout ? `<hr><p class="sub centro">Ainda não tem o app?</p><a class="btn sec" href="${esc(A.checkout)}">Liberar o app · ${A.preco} ${A.periodo}</a>` : ""}
      <a class="link" href="${zap()}" target="_blank" rel="noopener">Não consegue entrar? Fale com a gente no WhatsApp</a></div>`;
  }
  async function entrar(email) {
    email = email.trim().toLowerCase(); const m = raiz.querySelector("[data-msg]"); const b = raiz.querySelector("button[type=submit]");
    if (!/^\S+@\S+\.\S+$/.test(email)) { m.textContent = "Confira o e-mail: parece que falta alguma coisa."; return; }
    b.disabled = true; b.textContent = "Conferindo…"; m.textContent = "";
    const r = await conferir(email);
    b.disabled = false; b.textContent = "Entrar";
    if (r.erro) { m.textContent = "Sem conexão com a internet. Confira o Wi-Fi ou os dados móveis e tente de novo."; return; }
    if (!r.ok) {
      m.innerHTML = r.motivo === "inativa" ? "O acesso deste e-mail terminou. Renove para continuar." : "Não achamos uma compra com este e-mail. Confira se é o mesmo e-mail da compra (às vezes tem uma letra diferente).<br>Se você acabou de pagar, espere 2 minutinhos e tente de novo.";
      return;
    }
    const novo = !D.conta || D.conta.email !== email;
    D.conta = { email, ate: r.ate, conferido: Date.now() }; if (novo && r.nome && !D.perfil.nome) D.perfil.nome = r.nome.split(" ")[0];
    salvar(); render();
  }
  function telaInativa() {
    raiz.innerHTML = `<div class="tela sem-abas"><div class="capa-topo" style="background-image:url(img/jesus.jpg)"></div>
      <h1 class="centro">O seu acesso terminou</h1>
      <p class="sub centro">O período do app para <b>${esc(D.conta.email)}</b> acabou. O seu diário, os seus pedidos e a sua jornada continuam guardados neste celular. Renove com o mesmo e-mail e tudo volta do ponto onde parou.</p>
      ${A.checkout ? `<a class="btn pulsa" href="${esc(A.checkout)}">Renovar por mais 30 dias · ${A.preco}</a>` : ""}
      <button class="btn sec" data-a="reconferir">Já paguei · conferir de novo</button>
      <button class="link" data-a="sair">Entrar com outro e-mail</button>
      <a class="link" href="${zap()}" target="_blank" rel="noopener">Falar com o suporte no WhatsApp</a></div>`;
  }

  // ---------- quiz (método da Milena: perguntas → preparando → diagnóstico) ----------
  const QUIZ = [
    { id: "intro", tipo: "info" },
    { id: "nome", tipo: "texto", p: "Qual é o seu nome?", sub: "É assim que o app vai falar com você e colocar o seu nome nas orações.", ph: "Seu primeiro nome", opcional: true },
    { id: "sementes", tipo: "multi", p: "O que você quer ver florescer na sua vida?", sub: "Pode marcar mais de uma. Cada escolha vira uma semente no seu campo de oração.", opcoes: SEMENTES },
    { id: "tempo", tipo: "escolha", p: "Há quanto tempo você ora por isso?", opcoes: [{ v: "agora", em: "🌱", t: "Comecei agora" }, { v: "meses", em: "🌿", t: "Há alguns meses" }, { v: "ano", em: "🌳", t: "Há mais de um ano" }, { v: "anos", em: "⏳", t: "Há muitos anos" }] },
    { id: "etapa", tipo: "escolha", p: "Onde você está no Plano de Oração de 30 Dias?", opcoes: [{ v: "nao", em: "📖", t: "Ainda não comecei" }, { v: "meio", em: "👣", t: "Estou no meio" }, { v: "fim", em: "🌾", t: "Já terminei os 30 dias" }] },
    { id: "dia", tipo: "numero", se: (R) => R.etapa === "meio", p: "Em qual dia você está?", sub: "O app continua dali. Os dias anteriores ficam marcados como feitos.", ph: "Ex.: 8" },
    { id: "horario", tipo: "escolha", p: "Qual é o melhor horário para o seu momento com Deus?", opcoes: [{ v: "manha", em: "🌅", t: "De manhã" }, { v: "tarde", em: "☀️", t: "À tarde" }, { v: "noite", em: "🌙", t: "À noite" }] },
    { id: "letra", tipo: "escolha", p: "Qual tamanho de letra fica melhor para você?", opcoes: [{ v: "normal", em: "🔤", t: "Normal" }, { v: "grande", em: "🔠", t: "Grande" }, { v: "enorme", em: "🔍", t: "Bem grande" }] },
  ];
  const perguntas = () => QUIZ.filter((q) => !q.se || q.se(D.resp));
  function quiz() {
    const Q = perguntas(); const i = Math.min(D.qi, Q.length);
    if (i >= Q.length) return carregando();
    const q = Q[i], v = D.resp[q.id];
    if (q.tipo === "info") {
      raiz.innerHTML = `<div class="tela sem-abas"><div class="capa-topo" style="background-image:url(img/jesus.jpg)"></div>
        <span class="rotulo centro">Boas-vindas ao seu app</span><h1 class="centro">O seu Plano de Oração agora mora no seu celular</h1>
        <p class="sub centro">Responda 6 perguntas rápidas e o app prepara a sua jornada, o seu campo de pedidos e o seu ano de colheita.</p>
        <div class="rodape-fixo"><button class="btn pulsa" data-a="q-prox">Começar</button></div></div>`;
      return;
    }
    let corpo;
    if (q.tipo === "escolha" || q.tipo === "multi") {
      corpo = `<div class="opcoes">${q.opcoes.map((o) => { const on = q.tipo === "multi" ? (v || []).includes(o.v) : v === o.v; return `<button class="op ${on ? "on" : ""}" data-a="q-op" data-v="${o.v}" aria-pressed="${on}"><span class="em">${o.em}</span><span>${o.t}</span></button>`; }).join("")}</div>`
        + (q.tipo === "multi" ? `<div style="margin-top:.4rem"><button class="btn" data-a="q-prox" ${(v || []).length ? "" : "disabled"}>Continuar</button></div>` : "");
    } else {
      corpo = `<form data-form="q"><div class="campo"><input id="q-in" ${q.tipo === "numero" ? 'type="number" inputmode="numeric" min="1" max="30"' : 'type="text" autocomplete="given-name"'} placeholder="${q.ph}" value="${esc(v ?? "")}" aria-label="${esc(q.p)}"></div>
        <div class="rodape-fixo"><button class="btn" type="submit">Continuar</button>${q.opcional ? `<button class="link" type="button" data-a="q-pula">Prefiro não dizer</button>` : ""}</div></form>`;
    }
    raiz.innerHTML = `<div class="tela sem-abas"><div class="passos"><button class="voltar" data-a="q-volta" aria-label="Voltar">‹</button><div class="barra"><i style="width:${Math.round((i / (Q.length - 1)) * 100)}%"></i></div></div>
      <h1>${q.p}</h1>${q.sub ? `<p class="sub">${q.sub}</p>` : ""}${corpo}</div>`;
    document.getElementById("q-in")?.focus();
  }
  function carregando() {
    const msgs = ["Separando os versículos da sua jornada…", "Plantando as suas sementes de oração…", "Preparando o seu ano de colheita…"];
    raiz.innerHTML = `<div class="tela sem-abas carregando"><div class="anel" id="anel"><b id="pct">0%</b></div><h2 id="cmsg">${msgs[0]}</h2><p class="sub">Colheita Abençoada</p></div>`;
    let p = 0; const iv = setInterval(() => {
      p += 4; const a = document.getElementById("anel"); if (!a) return clearInterval(iv);
      a.style.setProperty("--p", p + "%"); document.getElementById("pct").textContent = p + "%";
      document.getElementById("cmsg").textContent = msgs[Math.min(2, Math.floor(p / 34))];
      if (p >= 100) { clearInterval(iv); setTimeout(diagnostico, 350); }
    }, 90);
  }
  function diagnostico() {
    const R = D.resp, n = (R.nome || "").trim().split(/\s+/)[0]; const sem = SEMENTES.filter((s) => (R.sementes || []).includes(s.v));
    const tempoTxt = { agora: "Você está começando, e todo começo com Deus é terra boa.", meses: "Você já ora há alguns meses. Agora cada pedido vai ter um lugar e um acompanhamento.", ano: "Você ora há mais de um ano. Nenhuma dessas orações se perdeu: agora você vai acompanhar cada uma, dia após dia.", anos: "Você ora há muitos anos. Nenhuma dessas orações se perdeu: agora você vai acompanhar cada uma, dia após dia." }[R.tempo] || "";
    const dia = Math.max(1, Math.min(30, parseInt(R.dia, 10) || 1));
    const etapaTxt = R.etapa === "fim" ? "Você já fez os 30 dias. O app abre direto o seu Ano de Colheita: 365 dias, um tema por mês, um dia liberado por vez." : R.etapa === "meio" ? `Você continua do Dia ${dia} da jornada, com tudo guardado aqui.` : "Hoje você começa o Dia 1 da jornada de 30 dias.";
    const g = C.plano.dias[29];
    raiz.innerHTML = `<div class="tela sem-abas"><span class="rotulo">Sua jornada está pronta</span><h1>${n ? esc(n) + ", a" : "A"} sua colheita começa hoje</h1>
      <p class="sub">${tempoTxt}</p>
      <div class="kpi"><div><b>30</b><span>dias de jornada</span></div><div><b>365</b><span>dias de colheita</span></div><div><b>${sem.length}</b><span>sementes plantadas</span></div></div>
      ${sem.slice(0, 3).map((s) => { const t = tema(s.tema); return `<div class="card">🌱 <b>${s.t}</b>: plantada no seu campo de oração. Oração sugerida: “${esc(t.oracoes[0].titulo)}”, na aba Orar.</div>`; }).join("")}
      <div class="card">👣 ${etapaTxt}</div>
      <div class="card dourado"><p class="versiculo">“${esc(g.verso)}”</p><span class="ref">${esc(g.ref)}</span></div>
      <div class="rodape-fixo"><button class="btn pulsa" data-a="q-fim">Entrar no meu app</button></div></div>`;
  }
  function terminarQuiz() {
    const R = D.resp; D.perfil.nome = (R.nome || "").trim(); D.perfil.horario = R.horario || "manha"; D.perfil.letra = R.letra || "normal";
    SEMENTES.filter((s) => (R.sementes || []).includes(s.v)).forEach((s) => { if (!D.pedidos.some((p) => p.texto === s.t)) D.pedidos.push({ id: uid(), texto: s.t, quem: "eu", data: hojeK(), regas: [], colhido: null, testemunho: "" }); });
    if (R.etapa === "meio") { const dia = Math.max(1, Math.min(30, parseInt(R.dia, 10) || 1)); for (let k = 1; k < dia; k++) D.plano.feitos[k] = D.plano.feitos[k] || "antes"; }
    if (R.etapa === "fim") { for (let k = 1; k <= 30; k++) D.plano.feitos[k] = D.plano.feitos[k] || "antes"; D.ano.inicio = D.ano.inicio || hojeK(); }
    D.quizFeito = true; D.aba = "hoje"; salvar(); aplicarLetra(); render();
  }

  // ---------- aba Hoje ----------
  function cardRenovar() {
    if (!A.checkout || !D.conta || D.conta.demo) return "";
    const restam = Math.ceil((D.conta.ate - Date.now()) / DIA); if (restam > 5) return "";
    return `<div class="card dourado"><span class="rotulo">⏳ O seu acesso termina em ${restam <= 1 ? "1 dia" : restam + " dias"}</span><p class="sub">Renove para continuar com as orações das horas, a jornada e os seus pedidos. Use o mesmo e-mail (<b>${esc(D.conta.email)}</b>) e nada do que você escreveu se perde.</p><a class="btn" href="${esc(A.checkout)}">Renovar por mais 30 dias · ${A.preco}</a></div>`;
  }
  function saudacao() { const h = new Date().getHours(); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; }
  function abaHoje() {
    const m = momentoDeHoje(); const seq = sequencia(); const v = C.versos[(Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / DIA)) % C.versos.length];
    const sem = ["D", "S", "T", "Q", "Q", "S", "S"]; let dots = "";
    for (let i = 6; i >= 0; i--) { const k = somaDias(hojeK(), -i); dots += `<div><i class="${D.momentos.includes(k) ? "on" : ""} ${i === 0 ? "hoje" : ""}">${D.momentos.includes(k) ? "✓" : ""}</i>${sem[dataDe(k).getDay()]}</div>`; }
    const plantadas = D.pedidos.filter((p) => !p.colhido), colhidas = D.pedidos.filter((p) => p.colhido);
    const op = oracaoParaAgora(), ot = tema(op.t), oo = ot.oracoes[op.i];
    let heroTxt;
    if (m.tipo === "dia") heroTxt = `<span class="rotulo">Jornada · Dia ${m.n} de 30</span><h2>${esc(m.d.titulo)}</h2><p class="sub" style="color:#e9dcc3">${esc(C.plano.semanas[m.d.semana].kicker)} · ${esc(C.plano.semanas[m.d.semana].nome)} · 7 min</p>`
      + (m.feito ? `<p class="sub" style="color:#e9dcc3">✅ Você já fez a jornada de hoje. O Dia ${m.n} fica para amanhã.</p><button class="btn sec" data-a="dia" data-n="${m.n}">Ler o Dia ${m.n} mesmo assim</button>` : `<button class="btn pulsa" data-a="dia" data-n="${m.n}">Começar o Dia ${m.n}</button>`);
    else heroTxt = `<span class="rotulo">Ano de Colheita · Dia ${m.k} de 365</span><h2>${esc(m.d.tema)}</h2><p class="sub" style="color:#e9dcc3">Leitura e oração · 3 min</p>`
      + (m.fimAno ? `<p class="sub" style="color:#e9dcc3">🌾 Você completou o ano inteiro. Que colheita!</p>` : m.feito ? `<p class="sub" style="color:#e9dcc3">✅ Feito hoje! O Dia ${m.k} é liberado amanhã.</p>` : `<button class="btn pulsa" data-a="anoDia" data-k="${m.k}">Começar o Dia ${m.k}</button>`);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), app = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    return cab(nome() ? esc(nome()) : "Seu dia com Deus", saudacao())
      + `<div class="card"><div class="linha" style="justify-content:space-between"><b>🔥 ${seq} ${seq === 1 ? "dia seguido" : "dias seguidos"}</b><span class="sub">${seq ? "Não deixe a chama apagar" : "Comece hoje a sua sequência"}</span></div><div class="semana">${dots}</div></div>`
      + `<div class="hero" style="background-image:url(img/jesus-faixa.jpg)"><div class="dentro">${heroTxt}</div></div>`
      + cardHoras()
      + cardRenovar()
      + `<div class="card"><span class="rotulo">Versículo do dia</span><p class="versiculo">“${esc(v.t)}”</p><span class="ref">${esc(v.r)}</span><div class="linha" style="margin-top:.7rem"><button class="pill" data-a="compartilharV">📤 Mandar no status</button>${ouvirBtn(v.t + ". " + v.r)}</div></div>`
      + `<div class="card"><span class="rotulo">Minha Colheita</span><p>🌱 <b>${plantadas.length}</b> ${plantadas.length === 1 ? "pedido plantado" : "pedidos plantados"} · 🌾 <b>${colhidas.length}</b> ${colhidas.length === 1 ? "colhido" : "colhidos"}</p>${plantadas.length ? `<button class="btn sec" data-a="regar" data-i="0">💧 Regar meus pedidos com oração</button>` : `<button class="btn sec" data-a="plantar">🌱 Plantar o meu primeiro pedido</button>`}</div>`
      + `<div class="card"><span class="rotulo">Oração para agora · ${ot.emo} ${esc(ot.nome)}</span><h3>${esc(oo.titulo)}</h3><button class="btn sec" data-a="oracao" data-t="${ot.id}" data-i="${op.i}">Orar agora</button></div>`
      + (!app && !D.instalarFechado ? `<div class="card"><span class="rotulo">📲 Coloque o app na tela do celular</span><p class="sub">${ios ? "No iPhone: toque em <b>Compartilhar</b> (o quadrado com a setinha) e depois em <b>Adicionar à Tela de Início</b>." : "Toque nos <b>3 pontinhos</b> do navegador e depois em <b>Adicionar à tela inicial</b> (ou <b>Instalar app</b>)."} Assim ele abre com um toque, como um aplicativo.</p><div class="linha">${instalarEvt ? `<button class="pill on" data-a="instalar">Instalar agora</button>` : ""}<button class="pill" data-a="instalado">Já coloquei</button></div></div>` : "")
      + (!D.lembrete ? `<div class="card"><span class="rotulo">⏰ Lembrete todo dia</span><p class="sub">Receba um aviso na agenda do celular no seu horário de oração.</p><button class="btn sec" data-a="lembrete">Quero o lembrete</button></div>` : "");
  }

  // ---------- telas de leitura ----------
  function telaDia(n) {
    const d = DIAS[n - 1], s = C.plano.semanas[d.semana], feito = D.plano.feitos[n];
    const ci = [7, 14, 21, 28].indexOf(n);
    return cabVoltar(`Dia ${n} de 30`) + `<span class="rotulo">${esc(s.kicker)} · ${esc(s.nome)}</span><h1>${esc(d.titulo)}</h1>
      <div class="card dourado"><span class="rotulo">📜 Leitura</span><p class="versiculo">“${esc(d.verso)}”</p><span class="ref">${esc(d.ref)}</span><div style="margin-top:.6rem">${ouvirBtn(d.verso + ". " + d.ref)}</div></div>
      <div class="card"><span class="rotulo">💭 Reflexão</span><p class="texto">${esc(d.reflexao)}</p>${ouvirBtn(d.reflexao)}</div>
      <div class="card"><span class="rotulo">🙏 Oração</span><p class="oracao">${esc(d.oracao)}</p>${ouvirBtn(d.oracao)}</div>
      <div class="card"><span class="rotulo">✍️ Para escrever</span><p>${esc(d.escrever)}</p><div class="campo"><textarea data-salvar="plano.escritos.${n}" placeholder="Escreva aqui, só você vai ler…" aria-label="${esc(d.escrever)}">${esc(D.plano.escritos[n] || "")}</textarea></div></div>
      <div class="card"><span class="rotulo">👣 Passo de hoje</span><p>${esc(d.passo)}</p><div class="check ${D.plano.passos[n] ? "on" : ""}" data-a="passo" data-n="${n}" role="checkbox" aria-checked="${!!D.plano.passos[n]}" tabindex="0"><i>${D.plano.passos[n] ? "✓" : ""}</i>Fiz o passo de hoje</div></div>
      ${ci >= 0 ? `<div class="card"><span class="rotulo">📋 Check-in da Semana ${ci + 1}</span>${C.plano.checkin.map((p, j) => `<div class="campo"><label>${esc(p)}</label><textarea style="min-height:4.5rem" data-salvar="plano.checkins.${ci + 1}.${j}">${esc(D.plano.checkins[ci + 1]?.[j] || "")}</textarea></div>`).join("")}</div>` : ""}
      ${n === 30 ? `<div class="card"><span class="rotulo">💌 Minha carta a Deus</span><div class="campo"><textarea style="min-height:10rem" data-salvar="plano.carta" placeholder="Querido Deus…">${esc(D.plano.carta || "")}</textarea></div></div>` : ""}
      ${feito && feito !== "antes" ? `<div class="card centro">✅ Dia concluído em ${fmt(feito)}</div>` : `<button class="btn pulsa" data-a="concluir" data-n="${n}">🙏 Amém · concluir o Dia ${n}</button>`}
      ${n < 30 ? `<button class="btn sec" data-a="dia" data-n="${n + 1}" data-troca="1">Próximo dia ›</button>` : ""}
      <p class="mini">${esc(C.fonte)}</p>`;
  }
  function telaAnoDia(k) {
    const d = ANO[k - 1], feito = D.ano.feitos[k];
    return cabVoltar(`Ano de Colheita · Dia ${k} de 365`) + `<span class="rotulo">${d.mes <= 12 ? "Mês " + d.mes + " · " : ""}${esc(d.tema)}</span><h1>Dia ${k}</h1>
      ${d.intro ? `<div class="card"><span class="rotulo">Começa um mês novo</span><p class="texto">${esc(d.intro)}</p>${d.oracaoMes ? `<p class="oracao">${esc(d.oracaoMes)}</p>` : ""}</div>` : ""}
      <div class="card dourado"><span class="rotulo">📜 Leitura de hoje</span><p class="versiculo">“${esc(d.verso)}”</p><span class="ref">${esc(d.ref)}</span><div class="linha" style="margin-top:.6rem">${ouvirBtn(d.verso + ". " + d.ref)}<button class="pill" data-a="lerBiblia" data-ref="${esc(d.ref)}">📖 Ler o capítulo inteiro</button></div></div>
      <div class="card"><span class="rotulo">🙏 Oração</span><p class="oracao">${esc(d.oracao)}</p>${ouvirBtn(d.oracao)}</div>
      <div class="card"><span class="rotulo">✍️ Para escrever</span><p>${esc(d.pergunta || "O que Deus falou com você hoje?")}</p><div class="campo"><textarea data-salvar="ano.escritos.${k}" placeholder="Escreva aqui, só você vai ler…">${esc(D.ano.escritos[k] || "")}</textarea></div></div>
      ${feito ? `<div class="card centro">✅ Dia concluído em ${fmt(feito)}</div>` : `<button class="btn pulsa" data-a="concluirAno" data-k="${k}">🙏 Amém · concluir o dia</button>`}
      <p class="mini">${esc(C.fonte)}</p>`;
  }
  function telaFim30() {
    const esc30 = Object.keys(D.plano.escritos).filter((k) => (D.plano.escritos[k] || "").trim()).length;
    return `<div class="centro" style="padding-top:1.5rem"><div style="font-size:4rem">🌾</div><h1>Você completou os 30 dias!</h1><p class="sub">${nome() ? esc(nome()) + ", c" : "C"}ada manhã de oração foi uma semente. Agora começa a colheita.</p></div>
      <div class="kpi"><div><b>30</b><span>dias com Deus</span></div><div><b>${esc30}</b><span>páginas escritas</span></div><div><b>${D.pedidos.filter((p) => p.colhido).length}</b><span>pedidos colhidos</span></div></div>
      <div class="card dourado"><span class="rotulo">O que vem agora</span><p>A partir de amanhã, o app libera o seu <b>Ano de Colheita</b>: 365 dias de leitura e oração, um tema por mês (Recomeço, Família, Fé, Força, Perdão, Sustento…), um dia de cada vez.</p></div>
      <button class="btn" data-a="diario">📓 Ler o meu diário</button><button class="btn sec" data-a="voltar">Voltar ao início</button>`;
  }
  function telaOracao(id, i) {
    const t = tema(id), o = t.oracoes[i], txt = comNome(o.oracao);
    return cabVoltar(`${t.emo} ${esc(t.nome)}`) + `<h1>${esc(o.titulo)}</h1>
      <div class="card dourado"><span class="rotulo">📜 Palavra</span><p class="versiculo">“${esc(o.verso)}”</p><span class="ref">${esc(o.ref)}</span></div>
      <div class="card"><span class="rotulo">💭 Para pensar</span><p class="texto">${esc(o.reflexao)}</p></div>
      <div class="card"><span class="rotulo">🙏 Ore comigo</span><p class="oracao">${esc(txt)}</p>${ouvirBtn(txt)}</div>
      ${t.cuidado ? `<div class="cuidado">💛 Se a tristeza ou a angústia estiverem pesadas demais, você não precisa passar por isso sem ajuda. Ligue <b>188</b> (CVV), de graça, 24 horas, ou procure um posto de saúde. Pedir ajuda também é um ato de fé.</div>` : ""}
      ${t.saude ? `<div class="cuidado">🩺 A oração caminha junto com o tratamento: continue seguindo as orientações da equipe de saúde.</div>` : ""}
      <button class="btn pulsa" data-a="amem">🙏 Amém</button>
      <button class="btn sec" data-a="compartilharO" data-t="${id}" data-i="${i}">📤 Mandar este versículo no status</button>
      ${t.oracoes[i + 1] ? `<button class="link" data-a="oracao" data-t="${id}" data-i="${i + 1}" data-troca="1">Outra oração deste tema ›</button>` : ""}
      <p class="mini">${esc(C.fonte)}</p>`;
  }
  function telaHora(j) {
    const x = H[j], o = x.oracoes[new Date().getDay()], txt = comNome(o.oracao), feita = horasFeitas().includes(x.h);
    return cabVoltar("🕘 Orações nas horas do dia") + `<span class="rotulo">${x.emo} ${x.h}h · ${esc(x.nome)}</span><h1>${esc(x.tema)}</h1>
      <p class="sub">Oração de ${DIAS_SEM[new Date().getDay()]}. Pare um minutinho, respire fundo e ore comigo.</p>
      <div class="card dourado"><span class="rotulo">📜 Palavra</span><p class="versiculo">“${esc(o.verso)}”</p><span class="ref">${esc(o.ref)}</span></div>
      <div class="card"><span class="rotulo">🙏 Ore comigo</span><p class="oracao">${esc(txt)}</p>${ouvirBtn(txt)}</div>
      ${feita ? `<p class="sub centro">✅ Você já orou a oração das ${x.h}h hoje.</p>` : `<button class="btn pulsa" data-a="horaAmem" data-i="${j}">🙏 Amém</button>`}
      <span class="rotulo" style="margin-top:1rem">As orações de hoje</span>${pilulasHoras(j, true)}
      ${!D.lembreteHoras ? `<button class="btn sec" data-a="lembreteHoras">⏰ Receber o aviso nos ${H.length} horários</button>` : ""}
      <p class="mini">${esc(C.fonte)}</p>`;
  }
  function telaTema(id) {
    const t = tema(id);
    return cabVoltar("Orar agora") + `<div style="font-size:2.6rem">${t.emo}</div><h1>${esc(t.nome)}</h1>
      ${t.oracoes.map((o, i) => `<button class="mes" data-a="oracao" data-t="${id}" data-i="${i}"><span class="n">${i + 1}</span><b>${esc(o.titulo)}<br><small class="sub">${esc(o.ref)}</small></b>›</button>`).join("")}`;
  }

  // ---------- aba Jornada ----------
  function abaJornada() {
    const feitos = Object.keys(D.plano.feitos).length, atual = jornadaAtual(), lib = anoLiberado(), feitosAno = Object.keys(D.ano.feitos).length;
    let html = cab("Sua jornada") + `<div class="card"><span class="rotulo">Etapa 1 · Plano de Oração de 30 Dias</span><div class="barra"><i style="width:${(feitos / 30) * 100}%"></i></div><p class="sub" style="margin:.4rem 0 0">${feitos} de 30 dias${atual ? " · você está no Dia " + atual : " · concluído 🌾"}</p></div>`;
    C.plano.semanas.forEach((s) => {
      html += `<h3 style="margin-top:1rem"><span class="ouro">${esc(s.kicker)}</span> · ${esc(s.nome)}</h3><p class="sub">${esc(s.intro)}</p><div class="grade-dias">${s.dias.map((n) => `<button class="dia ${D.plano.feitos[n] ? "feito" : ""} ${n === atual ? "atual" : ""}" data-a="dia" data-n="${n}" aria-label="Dia ${n}">${D.plano.feitos[n] ? "✓" : n}<small>${D.plano.feitos[n] ? n : ""}</small></button>`).join("")}</div>`;
    });
    html += `<button class="btn sec" style="margin-top:1rem" data-a="diario">📓 Meu diário (tudo o que eu escrevi)</button><hr>
      <div class="card dourado"><span class="rotulo">Etapa 2 · Colheita do Ano Inteiro</span>
      ${D.ano.inicio ? `<div class="barra"><i style="width:${(feitosAno / 365) * 100}%"></i></div><p class="sub" style="margin:.4rem 0 0">${feitosAno} de 365 dias feitos · ${lib} liberados até hoje. Todo dia um novo dia é liberado.</p>`
        : `<p>365 dias de leitura e oração, um tema por mês. Começa quando você terminar os 30 dias da jornada, um dia liberado por vez.</p><button class="link" data-a="comecarAno">Quero começar o Ano de Colheita agora</button>`}</div>`;
    let ini = 0;
    C.ano.forEach((m, mi) => {
      const de = ini + 1; ini += m.dias.length; const tranc = !D.ano.inicio || de > lib;
      const feitosMes = m.dias.filter((_, j) => D.ano.feitos[de + j]).length;
      html += `<button class="mes ${tranc ? "trancado" : ""}" data-a="mes" data-m="${mi}"><span class="n">${m.n <= 12 ? m.n : "🌾"}</span><b>${esc(m.tema)}<br><small class="sub">${tranc ? (D.ano.inicio ? "🔒 libera em " + fmt(somaDias(D.ano.inicio, de - 1)) : "🔒 depois dos 30 dias") : feitosMes + " de " + m.dias.length + " dias"}</small></b>›</button>`;
    });
    return html;
  }
  function telaMes(mi) {
    const m = C.ano[mi]; let de = 1; for (let j = 0; j < mi; j++) de += C.ano[j].dias.length; const lib = anoLiberado();
    return cabVoltar("Ano de Colheita") + `<span class="rotulo">${m.n <= 12 ? "Mês " + m.n : "Final do ano"}</span><h1>${esc(m.tema)}</h1><p class="texto">${esc(m.intro)}</p>
      <div class="grade-dias">${m.dias.map((_, j) => { const k = de + j, tr = !D.ano.inicio || k > lib; return `<button class="dia ${D.ano.feitos[k] ? "feito" : ""} ${tr ? "trancado" : ""}" ${tr ? "disabled" : `data-a="anoDia" data-k="${k}"`} aria-label="Dia ${k}">${tr ? "🔒" : D.ano.feitos[k] ? "✓" : j + 1}<small>${tr ? "" : "dia " + k}</small></button>`; }).join("")}</div>
      <p class="sub">Um dia novo é liberado a cada dia.</p>`;
  }
  function telaDiario() {
    const itens = [];
    DIAS.forEach((d) => { const t = (D.plano.escritos[d.n] || "").trim(); if (t) itens.push(`<div class="card"><span class="rotulo">Dia ${d.n} · ${esc(d.titulo)}</span><p class="sub">${esc(d.escrever)}</p><p class="texto">${esc(t)}</p></div>`); });
    Object.entries(D.plano.checkins).forEach(([w, r]) => { const t = Object.values(r || {}).filter((x) => (x || "").trim()); if (t.length) itens.push(`<div class="card"><span class="rotulo">Check-in da Semana ${w}</span>${Object.entries(r).map(([j, x]) => (x || "").trim() ? `<p class="sub">${esc(C.plano.checkin[j])}</p><p class="texto">${esc(x)}</p>` : "").join("")}</div>`); });
    if ((D.plano.carta || "").trim()) itens.push(`<div class="card dourado"><span class="rotulo">💌 Minha carta a Deus</span><p class="texto">${esc(D.plano.carta)}</p></div>`);
    Object.entries(D.ano.escritos).forEach(([k, t]) => { if ((t || "").trim()) itens.push(`<div class="card"><span class="rotulo">Ano de Colheita · Dia ${k}</span><p class="texto">${esc(t)}</p></div>`); });
    return cabVoltar("Meu diário") + `<h1>📓 Meu diário</h1>` + (itens.join("") || `<div class="vazio"><span class="grande">✍️</span>Ainda não tem nada escrito. Cada dia da jornada tem um espaço "Para escrever".</div>`)
      + (itens.length ? `<button class="btn sec" data-a="baixar">⬇️ Baixar uma cópia do meu diário</button>` : "");
  }

  // ---------- aba Colheita ----------
  const planta = (p) => { const n = p.regas.length; return p.colhido ? "🌾" : n === 0 ? "🌰" : n < 3 ? "🌱" : n < 7 ? "🌿" : n < 14 ? "🪴" : "🌻"; };
  const QUEM = { eu: "Por mim", familia: "Pela família", amizade: "Por uma amizade", outra: "Por outra pessoa" };
  function abaColheita() {
    const pl = D.pedidos.filter((p) => !p.colhido), co = D.pedidos.filter((p) => p.colhido), regas = D.pedidos.reduce((s, p) => s + p.regas.length, 0), hoje = hojeK();
    return cab("Minha Colheita") + `<p class="sub">Plante cada pedido, regue com oração todos os dias e registre quando Deus responder. Aqui você vê a sua fé dando fruto.</p>
      <div class="kpi"><div><b>${pl.length}</b><span>plantados</span></div><div><b>${regas}</b><span>orações feitas</span></div><div><b>${co.length}</b><span>colhidos</span></div></div>
      <button class="btn" data-a="plantar">🌱 Plantar um pedido</button>${pl.length ? `<button class="btn sec" data-a="regar" data-i="0">💧 Regar todos com oração agora</button>` : ""}
      <h2 style="margin-top:1.2rem">Plantados</h2>
      ${pl.map((p) => { const regado = p.regas.includes(hoje); return `<div class="pedido"><div class="topo"><span class="planta">${planta(p)}</span><div style="flex:1"><p>${esc(p.texto)}</p><span class="sub">${QUEM[p.quem] || ""} · plantado ${p.data === hoje ? "hoje" : "há " + diasEntre(p.data, hoje) + " dias"} · ${p.regas.length} ${p.regas.length === 1 ? "oração" : "orações"}</span></div><button class="icone-btn" data-a="editarPedido" data-id="${p.id}" aria-label="Editar pedido">⋯</button></div>
        <div class="acoes"><button class="pill ${regado ? "on" : ""}" data-a="regarUm" data-id="${p.id}" ${regado ? "disabled" : ""}>${regado ? "💧 Regado hoje" : "💧 Orei hoje"}</button><button class="pill" data-a="colher" data-id="${p.id}">🌾 Foi respondido!</button></div></div>`; }).join("") || `<div class="vazio"><span class="grande">🌰</span>Nenhuma semente plantada ainda.</div>`}
      <h2 style="margin-top:1.2rem">Colhidos 🌾</h2>
      ${co.map((p) => `<div class="pedido colhido"><div class="topo"><span class="planta">🌾</span><div style="flex:1"><p>${esc(p.texto)}</p><span class="sub">Colhido em ${fmt(p.colhido)}, depois de ${Math.max(1, diasEntre(p.data, p.colhido))} ${diasEntre(p.data, p.colhido) === 1 ? "dia" : "dias"} e ${p.regas.length} orações</span>${p.testemunho ? `<p class="texto" style="margin-top:.5rem">“${esc(p.testemunho)}”</p>` : ""}</div></div>
        <div class="acoes"><button class="pill" data-a="compartilharT" data-id="${p.id}">📤 Compartilhar o testemunho</button></div></div>`).join("") || `<div class="vazio"><span class="grande">🌾</span>Quando Deus responder um pedido, toque em “Foi respondido!”. Ele vem para cá, com o seu testemunho.</div>`}`;
  }
  const oracaoPedido = (p) => comNome(`Senhor, sou eu, {nome}. Eu Te entrego este pedido: “${p.texto}”. Tu conheces cada detalhe e o tempo certo de cada coisa. Cuida disso do Teu jeito, e dá-me paz e paciência enquanto eu espero. Eu confio em Ti. Em nome de Jesus, amém.`);
  function telaRegar(i) {
    const pl = D.pedidos.filter((p) => !p.colhido);
    if (!pl.length || i >= pl.length) return cabVoltar("Regar") + `<div class="centro" style="padding-top:2rem"><div style="font-size:4rem">💧</div><h1>Você regou ${pl.length} ${pl.length === 1 ? "semente" : "sementes"} hoje</h1><p class="sub">Volte amanhã para regar de novo. Toda semente cresce com constância.</p></div><button class="btn" data-a="voltar">Voltar</button>`;
    const p = pl[i];
    return cabVoltar(`Pedido ${i + 1} de ${pl.length}`) + `<div class="centro"><div style="font-size:3.4rem">${planta(p)}</div><h1>${esc(p.texto)}</h1><p class="sub">${QUEM[p.quem] || ""} · ${p.regas.length} orações até agora</p></div>
      <div class="card"><span class="rotulo">🙏 Ore em voz alta ou em silêncio</span><p class="oracao">${esc(oracaoPedido(p))}</p>${ouvirBtn(oracaoPedido(p))}</div>
      <button class="btn pulsa" data-a="regarProx" data-id="${p.id}" data-i="${i}">💧 Amém · ${i + 1 < pl.length ? "próximo pedido ›" : "terminar"}</button>`;
  }

  // ---------- aba Orar ----------
  const abaOrar = () => cab("Orar agora") + cardHoras() + `<p class="sub">Escolha o que está no seu coração. São ${C.temas.reduce((s, t) => s + t.oracoes.length, 0)} orações para os momentos da vida, com o seu nome.</p>
    <div class="grade2">${C.temas.map((t) => `<button class="tema" data-a="tema" data-t="${t.id}"><span class="em">${t.emo}</span><b>${esc(t.nome)}</b><small>${t.oracoes.length} orações</small></button>`).join("")}</div>`;

  // ---------- aba Bíblia ----------
  let indice = null; const cacheLivro = {};
  async function carregarIndice() { if (!indice) indice = await (await fetch("biblia/indice.json")).json(); return indice; }
  async function livro(c) { if (!cacheLivro[c]) cacheLivro[c] = await (await fetch(`biblia/pt/${c}.json`)).json(); return cacheLivro[c]; }
  const todosLivros = () => [...indice.livros, ...indice.deuterocanonicos];
  const normal = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  function acharRef(txt) {
    const m = txt.trim().match(/^(.+?)\s+(\d+)(?::(\d+))?/); if (!m) return null; const n = normal(m[1]);
    const l = todosLivros().find((x) => normal(x.pt) === n) || todosLivros().find((x) => normal(x.pt).startsWith(n)); if (!l) return null;
    return { c: l.c, cap: Math.min(+m[2], l.caps), v: m[3] ? +m[3] : 0 };
  }
  async function abaBiblia(el) {
    await carregarIndice(); const nav = D.biblia;
    if (nav && nav.c && nav.aberto) {
      const caps = await livro(nav.c), l = todosLivros().find((x) => x.c === nav.c), cap = Math.min(nav.cap || 1, caps.length);
      const texto = caps[cap - 1].map((v) => v.replace(/\s+([,.;:!?])/g, "$1")).join(" ");
      el.innerHTML = `<div class="cab"><button class="voltar" data-a="bibliaLivros" aria-label="Voltar aos livros">‹</button><h1 style="flex:1;margin:0 0 0 .6rem">${esc(l.pt)} ${cap}</h1><button class="icone-btn" data-a="ajustes" aria-label="Ajustes">⚙️</button></div>
        <div class="linha" style="margin-bottom:.4rem">${ouvirBtn(l.pt + ", capítulo " + cap + ". " + texto)}</div>
        <details class="caps-box"><summary>Escolher capítulo (${caps.length})</summary><div class="caps">${caps.map((_, i) => `<button class="${i + 1 === cap ? "on" : ""}" data-a="cap" data-cap="${i + 1}">${i + 1}</button>`).join("")}</div></details>
        <div class="capitulo">${caps[cap - 1].map((v, i) => `<span class="${nav.v === i + 1 ? "marca" : ""}"><sup>${i + 1}</sup>${esc(v.replace(/\s+([,.;:!?])/g, "$1"))} </span>`).join("")}</div>
        <div class="linha" style="justify-content:space-between;margin-top:1rem">${cap > 1 ? `<button class="pill" data-a="cap" data-cap="${cap - 1}">‹ Capítulo ${cap - 1}</button>` : "<span></span>"}${cap < caps.length ? `<button class="pill" data-a="cap" data-cap="${cap + 1}">Capítulo ${cap + 1} ›</button>` : ""}</div>
        <p class="mini">${esc(C.fonte)}</p>`;
      if (nav.v) setTimeout(() => el.querySelector(".marca")?.scrollIntoView({ block: "center" }), 60);
      return;
    }
    const lista = (arr) => arr.map((l) => `<button data-a="livro" data-c="${l.c}">${esc(l.pt)}<small>${l.caps} cap.</small></button>`).join("");
    const at = indice.livros.slice(0, 39), nt = indice.livros.slice(39);
    el.innerHTML = cab("Bíblia") + `<form data-form="busca"><div class="campo"><input id="busca" placeholder="Procurar: ex. João 3:16 ou Salmos 23" aria-label="Procurar passagem"></div></form>
      ${nav && nav.c ? `<button class="btn sec" data-a="continuarBiblia">📖 Continuar lendo: ${esc(todosLivros().find((x) => x.c === nav.c).pt)} ${nav.cap}</button>` : ""}
      <h2 style="margin-top:1rem">Antigo Testamento</h2><div class="livros">${lista(at)}</div><h2 style="margin-top:1rem">Novo Testamento</h2><div class="livros">${lista(nt)}</div>
      <h2 style="margin-top:1rem">Deuterocanônicos (Bíblia católica)</h2><div class="livros">${lista(indice.deuterocanonicos)}</div><p class="mini">${esc(C.fonte)}</p>`;
  }

  // ---------- ajustes ----------
  function telaAjustes() {
    const c = D.conta || {}; const ate = c.ate ? new Date(c.ate).toLocaleDateString("pt-BR") : "";
    return cabVoltar("Ajustes") + `<h1>Ajustes</h1>
      <div class="card"><div class="campo"><label for="nm">Seu nome (vai nas orações)</label><input id="nm" data-salvar="perfil.nome" value="${esc(D.perfil.nome)}" placeholder="Seu primeiro nome"></div></div>
      <div class="card"><span class="rotulo">Tamanho da letra</span><div class="linha">${[["normal", "Normal"], ["grande", "Grande"], ["enorme", "Bem grande"]].map(([v, t]) => `<button class="pill ${D.perfil.letra === v ? "on" : ""}" data-a="letra" data-v="${v}">${t}</button>`).join("")}</div></div>
      <div class="card"><span class="rotulo">🕘 Orações nas horas do dia</span><p class="sub">Aviso na agenda do celular às ${H.map((x) => x.h + "h").join(", ")}.</p><button class="btn sec" data-a="lembreteHoras">Colocar os ${H.length} avisos na agenda</button></div>
      <div class="card"><span class="rotulo">⏰ Lembrete diário</span><div class="linha" style="margin-bottom:.6rem">${[["manha", "🌅 7h"], ["tarde", "☀️ 14h"], ["noite", "🌙 20h"]].map(([v, t]) => `<button class="pill ${D.perfil.horario === v ? "on" : ""}" data-a="horario" data-v="${v}">${t}</button>`).join("")}</div><button class="btn sec" data-a="lembrete">Colocar o lembrete na agenda</button></div>
      <div class="card"><span class="rotulo">Seu acesso</span><p>${c.demo ? "Modo demonstração (só neste computador)." : `Conta: <b>${esc(c.email || "")}</b><br>Liberado até: <b>${ate}</b>.`}</p>
        <p class="sub">O app é liberado por 30 dias a cada pagamento. Não tem cobrança automática: quando o prazo estiver no fim, o app avisa e você renova se quiser, com o mesmo e-mail. Garantia de 7 dias na primeira compra.</p>
        ${A.checkout && !c.demo ? `<a class="btn sec" href="${esc(A.checkout)}">Renovar por mais 30 dias · ${A.preco}</a>` : ""}
        <button class="btn sec" data-a="reconferir">Atualizar o meu acesso</button><button class="link" data-a="sair">Sair desta conta</button></div>
      <div class="card"><span class="rotulo">Suporte</span><p><a href="${zap()}" target="_blank" rel="noopener">💬 WhatsApp: (11) 97016-2385</a><br><a href="mailto:${C.suporte.email}">✉️ ${C.suporte.email}</a></p></div>
      <div class="card"><span class="rotulo">Seus dados</span><p class="sub">O seu diário, os seus pedidos e as suas anotações ficam só neste celular. Nada disso vai para a internet. O app só confere o e-mail da compra.</p>
        <button class="btn sec" data-a="baixar">⬇️ Baixar uma cópia do meu diário</button><button class="btn sec" data-a="recomecar">↺ Recomeçar a jornada de 30 dias</button><button class="link" data-a="apagar" style="color:var(--alerta)">Apagar tudo deste celular</button></div>
      <p class="mini">Colheita Abençoada · versão ${C.versao}<br>${esc(C.fonte)}</p>`;
  }
  function lembrete() {
    const hora = { manha: 7, tarde: 14, noite: 20 }[D.perfil.horario] || 7; const d = new Date(); const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const url = location.origin + location.pathname; const tit = "🙏 Meu momento com Deus";
    const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(tit)}&details=${encodeURIComponent("Abra o app Colheita Abençoada: " + url)}&dates=${ymd}T${pad(hora)}0000/${ymd}T${pad(hora)}1500&ctz=America/Sao_Paulo&recur=${encodeURIComponent("RRULE:FREQ=DAILY")}`;
    folha(`<h2>⏰ Lembrete todo dia às ${hora}h</h2><p class="sub">Escolha a agenda do seu celular. O aviso aparece todo dia no seu horário, mesmo com o app fechado.</p>
      <a class="btn" href="${g}" target="_blank" rel="noopener" data-a="lembreteFeito">Agenda do Google (Android)</a><button class="btn sec" data-a="ics" data-h="${hora}">Calendário do iPhone</button><button class="link" data-a="fecharFolha">Agora não</button>`);
  }
  function baixarIcs(hora) {
    const d = new Date(); const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; const agora = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Colheita Abencoada//App//PT", "BEGIN:VEVENT", "UID:colheita-" + uid() + "@app", "DTSTAMP:" + agora, `DTSTART:${ymd}T${pad(hora)}0000`, "DURATION:PT15M", "RRULE:FREQ=DAILY", "SUMMARY:🙏 Meu momento com Deus", "DESCRIPTION:Abra o app Colheita Abençoada: " + location.origin + location.pathname, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Meu momento com Deus", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "lembrete-colheita.ics"; a.click();
  }
  function lembreteHoras() {
    const d = new Date(); const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; const url = location.origin + location.pathname;
    const g = (x) => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${x.emo} Oração das ${x.h}h`)}&details=${encodeURIComponent(`${x.tema}. Abra o app Colheita Abençoada: ${url}`)}&dates=${ymd}T${pad(x.h)}0000/${ymd}T${pad(x.h)}0500&ctz=America/Sao_Paulo&recur=${encodeURIComponent("RRULE:FREQ=DAILY")}`;
    folha(`<h2>⏰ Aviso nas horas do dia</h2><p class="sub">O celular avisa às ${H.map((x) => x.h + "h").join(", ")}, mesmo com o app fechado.</p>
      <span class="rotulo">No Android (Agenda do Google): toque em cada horário e salve</span><div class="linha" style="margin-bottom:.8rem">${H.map((x) => `<a class="pill" href="${g(x)}" target="_blank" rel="noopener">${x.emo} ${x.h}h</a>`).join("")}</div>
      <span class="rotulo">No iPhone: um arquivo com os ${H.length} avisos</span><button class="btn sec" data-a="icsHoras">Colocar no Calendário do iPhone</button>
      <button class="btn" data-a="lembreteHorasFeito">Pronto, já coloquei</button><button class="link" data-a="fecharFolha">Agora não</button>`);
  }
  function baixarIcsHoras() {
    const d = new Date(); const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; const agora = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z"; const url = location.origin + location.pathname;
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Colheita Abencoada//App//PT"];
    H.forEach((x) => L.push("BEGIN:VEVENT", `UID:colheita-hora${x.h}-${uid()}@app`, "DTSTAMP:" + agora, `DTSTART:${ymd}T${pad(x.h)}0000`, "DURATION:PT5M", "RRULE:FREQ=DAILY", `SUMMARY:${x.emo} Oração das ${x.h}h`, `DESCRIPTION:${x.tema}. Abra o app Colheita Abençoada: ${url}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:Oração das ${x.h}h`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"));
    L.push("END:VCALENDAR");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([L.join("\r\n")], { type: "text/calendar" })); a.download = "oracoes-nas-horas.ics"; a.click();
  }
  function baixarDiario() {
    const L = [`MEU DIÁRIO · COLHEITA ABENÇOADA`, `Salvo em ${new Date().toLocaleDateString("pt-BR")}`, ""];
    DIAS.forEach((d) => { const t = (D.plano.escritos[d.n] || "").trim(); if (t) L.push(`DIA ${d.n} · ${d.titulo}`, d.escrever, t, ""); });
    Object.entries(D.plano.checkins).forEach(([w, r]) => { L.push(`CHECK-IN DA SEMANA ${w}`); Object.entries(r || {}).forEach(([j, x]) => { if ((x || "").trim()) L.push(C.plano.checkin[j], x); }); L.push(""); });
    if ((D.plano.carta || "").trim()) L.push("MINHA CARTA A DEUS", D.plano.carta, "");
    Object.entries(D.ano.escritos).forEach(([k, t]) => { if ((t || "").trim()) L.push(`ANO DE COLHEITA · DIA ${k}`, t, ""); });
    L.push("MEUS PEDIDOS"); D.pedidos.forEach((p) => L.push(`${p.colhido ? "🌾 Colhido em " + fmt(p.colhido) : "🌱 Plantado em " + fmt(p.data)} · ${p.texto}${p.testemunho ? " · Testemunho: " + p.testemunho : ""}`));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([L.join("\n")], { type: "text/plain;charset=utf-8" })); a.download = "meu-diario-colheita.txt"; a.click();
  }

  // ---------- render ----------
  let instalarEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); instalarEvt = e; if (D.quizFeito && !vistas.length && D.aba === "hoje") render(); });
  function render() {
    aplicarLetra(); fecharFolha();
    const s = situacao();
    if (s === "sem") return telaEntrar();
    if (s === "inativa") return telaInativa();
    if (!D.quizFeito) return quiz();
    const v = vistas[vistas.length - 1];
    if (v) {
      const html = v.t === "dia" ? telaDia(v.n) : v.t === "anoDia" ? telaAnoDia(v.k) : v.t === "fim30" ? telaFim30() : v.t === "oracao" ? telaOracao(v.id, v.i) : v.t === "hora" ? telaHora(v.i) : v.t === "tema" ? telaTema(v.id)
        : v.t === "mes" ? telaMes(v.m) : v.t === "diario" ? telaDiario() : v.t === "regar" ? telaRegar(v.i) : telaAjustes();
      raiz.innerHTML = `<div class="tela sem-abas">${html}</div>`; return;
    }
    const ABAS = [["hoje", "☀️", "Hoje"], ["jornada", "🌾", "Jornada"], ["colheita", "🌱", "Colheita"], ["orar", "🙏", "Orar"], ["biblia", "📖", "Bíblia"]];
    raiz.innerHTML = `<div class="tela" id="corpo"></div><nav class="abas" aria-label="Seções do app">${ABAS.map(([id, ic, r]) => `<button class="${D.aba === id ? "on" : ""}" data-a="aba" data-id="${id}" ${D.aba === id ? 'aria-current="page"' : ""}><span class="ic">${ic}</span>${r}</button>`).join("")}</nav>`;
    const el = document.getElementById("corpo");
    if (D.aba === "biblia") { el.innerHTML = `<div class="vazio">Abrindo a Bíblia…</div>`; abaBiblia(el).catch(() => { el.innerHTML = cab("Bíblia") + `<div class="vazio">Não deu para abrir a Bíblia agora. Confira a internet: depois de aberto uma vez, cada livro fica guardado no celular.</div>`; }); return; }
    el.innerHTML = D.aba === "jornada" ? abaJornada() : D.aba === "colheita" ? abaColheita() : D.aba === "orar" ? abaOrar() : abaHoje();
  }
  const trocarVista = (v) => { vistas[vistas.length - 1] = v; render(); window.scrollTo(0, 0); };

  // ---------- eventos ----------
  document.addEventListener("input", (e) => { const p = e.target.dataset?.salvar; if (p) { setPath(D, p, e.target.value); salvar(); } });
  document.addEventListener("submit", (e) => {
    const f = e.target.dataset.form; if (!f) return; e.preventDefault();
    if (f === "entrar") return entrar(document.getElementById("em").value);
    if (f === "q") { const Q = perguntas(), q = Q[D.qi], val = document.getElementById("q-in").value.trim(); if (!val && !q.opcional) return; D.resp[q.id] = q.tipo === "numero" ? Math.max(1, Math.min(30, parseInt(val, 10) || 1)) : val; D.qi++; salvar(); return quiz(); }
    if (f === "busca") { const r = acharRef(document.getElementById("busca").value); if (r) { D.biblia = { ...r, aberto: true }; salvar(); render(); } else aviso("Não achei. Tente assim: João 3:16"); }
  });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('[role="checkbox"]')) { e.preventDefault(); e.target.click(); } });
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-a]"); if (!el) return; const a = el.dataset.a, ds = el.dataset;
    const pedido = (id) => D.pedidos.find((p) => p.id === id);
    switch (a) {
      case "voltar": return voltar();
      case "fecharFolha": return fecharFolha();
      case "aba": D.aba = ds.id; salvar(); pararVoz(); render(); return window.scrollTo(0, 0);
      case "ajustes": return abrir({ t: "ajustes" });
      case "ouvir": return ouvir(el, ds.t);
      // quiz
      case "q-prox": D.qi++; salvar(); return quiz();
      case "q-pula": D.qi++; salvar(); return quiz();
      case "q-volta": D.qi = Math.max(0, D.qi - 1); salvar(); return quiz();
      case "q-op": { const q = perguntas()[D.qi]; if (q.tipo === "multi") { const arr = D.resp[q.id] || []; D.resp[q.id] = arr.includes(ds.v) ? arr.filter((x) => x !== ds.v) : arr.concat(ds.v); salvar(); return quiz(); }
        D.resp[q.id] = ds.v; if (q.id === "letra") { D.perfil.letra = ds.v; aplicarLetra(); } el.classList.add("on"); salvar(); return setTimeout(() => { D.qi++; salvar(); quiz(); }, 220); }
      case "q-fim": return terminarQuiz();
      // assinatura
      case "reconferir": { el.disabled = true; el.textContent = "Conferindo…"; await reconferir(true); if (situacao() === "inativa") { render(); aviso("Ainda não encontramos o pagamento. Se acabou de pagar, espere 2 minutinhos."); } else { aviso("Acesso ativo ✓"); render(); } return; }
      case "sair": D.conta = null; salvar(); vistas = []; return render();
      // leitura
      case "dia": return ds.troca ? trocarVista({ t: "dia", n: +ds.n }) : abrir({ t: "dia", n: +ds.n });
      case "anoDia": return abrir({ t: "anoDia", k: +ds.k });
      case "passo": D.plano.passos[ds.n] = !D.plano.passos[ds.n]; salvar(); return render();
      case "concluir": { const n = +ds.n; D.plano.feitos[n] = hojeK(); if (n === 30 || !jornadaAtual()) D.ano.inicio = D.ano.inicio || somaDias(hojeK(), 1); marcaMomento(); confete(); if (!jornadaAtual()) return trocarVista({ t: "fim30" }); aviso(`Dia ${n} concluído 🌾`); return render(); }
      case "concluirAno": D.ano.feitos[+ds.k] = hojeK(); marcaMomento(); confete(); aviso("Dia concluído 🌾"); return render();
      case "comecarAno": D.ano.inicio = hojeK(); salvar(); aviso("Ano de Colheita liberado: Dia 1 já está disponível"); return render();
      case "mes": if (el.classList.contains("trancado") && !D.ano.inicio) return aviso("O Ano de Colheita começa depois dos 30 dias da jornada."); return abrir({ t: "mes", m: +ds.m });
      case "diario": return abrir({ t: "diario" });
      case "lerBiblia": { await carregarIndice(); const r = acharRef(ds.ref); if (r) { D.biblia = { ...r, aberto: true }; D.aba = "biblia"; salvar(); vistas = []; render(); window.scrollTo(0, 0); } return; }
      // orar
      case "tema": return abrir({ t: "tema", id: ds.t });
      case "oracao": return ds.troca ? trocarVista({ t: "oracao", id: ds.t, i: +ds.i }) : abrir({ t: "oracao", id: ds.t, i: +ds.i });
      case "hora": return ds.troca ? trocarVista({ t: "hora", i: +ds.i }) : abrir({ t: "hora", i: +ds.i });
      case "horaAmem": { const x = H[+ds.i], k = hojeK(); D.horas = D.horas || {}; const arr = D.horas[k] || []; if (!arr.includes(x.h)) arr.push(x.h); D.horas[k] = arr;
        Object.keys(D.horas).forEach((q) => { if (diasEntre(q, k) > 60) delete D.horas[q]; }); marcaMomento(); confete();
        const prox = H.find((y) => y.h > x.h && !arr.includes(y.h)); aviso(prox ? `Amém 🙏 A próxima oração é às ${prox.h}h` : "Amém 🙏 Você orou nas horas de hoje"); return render(); }
      case "lembreteHoras": return lembreteHoras();
      case "icsHoras": baixarIcsHoras(); D.lembreteHoras = true; salvar(); aviso("Abra o arquivo baixado para colocar os avisos na agenda"); return;
      case "lembreteHorasFeito": D.lembreteHoras = true; salvar(); fecharFolha(); aviso("Avisos guardados ⏰"); return render();
      case "amem": marcaMomento(); confete(); return aviso("Amém 🙏 Seu momento com Deus de hoje está marcado.");
      case "compartilharV": { const v = C.versos[(Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / DIA)) % C.versos.length]; return compartilhar({ rotulo: "Versículo do dia", texto: v.t, ref: v.r, arquivo: "versiculo-do-dia.jpg" }); }
      case "compartilharO": { const o = tema(ds.t).oracoes[+ds.i]; return compartilhar({ rotulo: "Palavra para hoje", texto: o.verso, ref: o.ref, arquivo: "palavra-para-hoje.jpg" }); }
      // colheita
      case "plantar": return folha(`<h2>🌱 Plantar um pedido</h2><form data-form-pedido><div class="campo"><label for="pd">Pelo que você quer orar?</label><textarea id="pd" placeholder="Ex.: a saúde da minha mãe, um emprego, paz em casa…"></textarea></div>
        <div class="linha" style="margin-bottom:.8rem">${Object.entries(QUEM).map(([v, t], i) => `<button type="button" class="pill ${i === 0 ? "on" : ""}" data-a="quem" data-v="${v}">${t}</button>`).join("")}</div><button class="btn" type="button" data-a="salvarPedido">Plantar 🌱</button></form>`);
      case "quem": el.parentElement.querySelectorAll(".pill").forEach((b) => b.classList.toggle("on", b === el)); return;
      case "salvarPedido": { const t = document.getElementById("pd").value.trim(); if (!t) return aviso("Escreva o seu pedido 🙂"); const q = document.querySelector('#folha .pill.on')?.dataset.v || "eu"; D.pedidos.unshift({ id: uid(), texto: t, quem: q, data: hojeK(), regas: [], colhido: null, testemunho: "" }); salvar(); fecharFolha(); aviso("Semente plantada 🌱"); return render(); }
      case "regarUm": { const p = pedido(ds.id); if (!p.regas.includes(hojeK())) p.regas.push(hojeK()); marcaMomento(); aviso("Semente regada 💧"); return render(); }
      case "regar": return abrir({ t: "regar", i: +ds.i });
      case "regarProx": { const p = pedido(ds.id); if (!p.regas.includes(hojeK())) p.regas.push(hojeK()); marcaMomento(); const prox = +ds.i + 1; if (prox >= D.pedidos.filter((x) => !x.colhido).length) confete(); return trocarVista({ t: "regar", i: prox }); }
      case "colher": return folha(`<h2>🌾 Que alegria!</h2><p class="sub">Conte como Deus respondeu (se quiser). Isso vai virar o seu testemunho.</p><div class="campo"><textarea id="tt" placeholder="Ex.: a cirurgia foi um sucesso…"></textarea></div><button class="btn verde" data-a="salvarColheita" data-id="${ds.id}">Guardar na minha colheita 🌾</button><button class="link" data-a="fecharFolha">Ainda não</button>`);
      case "salvarColheita": { const p = pedido(ds.id); p.colhido = hojeK(); p.testemunho = document.getElementById("tt").value.trim(); salvar(); fecharFolha(); confete(); aviso("Pedido colhido! 🌾 Glória a Deus"); return render(); }
      case "editarPedido": { const p = pedido(ds.id); return folha(`<h2>Editar pedido</h2><div class="campo"><textarea id="pe">${esc(p.texto)}</textarea></div><button class="btn" data-a="salvarEdicao" data-id="${p.id}">Salvar</button><button class="btn sec" data-a="apagarPedido" data-id="${p.id}">Tirar este pedido</button><button class="link" data-a="fecharFolha">Cancelar</button>`); }
      case "salvarEdicao": { const t = document.getElementById("pe").value.trim(); if (t) pedido(ds.id).texto = t; salvar(); fecharFolha(); return render(); }
      case "apagarPedido": D.pedidos = D.pedidos.filter((p) => p.id !== ds.id); salvar(); fecharFolha(); return render();
      case "compartilharT": { const p = pedido(ds.id); return compartilhar({ rotulo: "Oração respondida 🌾", texto: p.testemunho || p.texto, ref: "", arquivo: "oracao-respondida.jpg" }); }
      // bíblia
      case "livro": D.biblia = { c: ds.c, cap: 1, v: 0, aberto: true }; salvar(); render(); return window.scrollTo(0, 0);
      case "cap": D.biblia = { ...D.biblia, cap: +ds.cap, v: 0, aberto: true }; salvar(); pararVoz(); render(); return window.scrollTo(0, 0);
      case "bibliaLivros": D.biblia = { ...D.biblia, aberto: false }; salvar(); pararVoz(); return render();
      case "continuarBiblia": D.biblia = { ...D.biblia, aberto: true }; salvar(); return render();
      // ajustes
      case "letra": D.perfil.letra = ds.v; salvar(); return render();
      case "horario": D.perfil.horario = ds.v; salvar(); return render();
      case "lembrete": return lembrete();
      case "lembreteFeito": D.lembrete = D.perfil.horario; salvar(); setTimeout(() => { fecharFolha(); render(); }, 400); return;
      case "ics": baixarIcs(+ds.h); D.lembrete = D.perfil.horario; salvar(); fecharFolha(); aviso("Abra o arquivo baixado para colocar na agenda"); return render();
      case "instalar": if (instalarEvt) { instalarEvt.prompt(); const r = await instalarEvt.userChoice; instalarEvt = null; if (r.outcome === "accepted") { D.instalarFechado = true; salvar(); } render(); } return;
      case "instalado": D.instalarFechado = true; salvar(); return render();
      case "baixar": return baixarDiario();
      case "recomecar": return folha(`<h2>Recomeçar a jornada?</h2><p class="sub">Os 30 dias voltam a ficar sem marcação. O que você escreveu continua guardado no diário.</p><button class="btn" data-a="recomecarSim">Sim, recomeçar do Dia 1</button><button class="link" data-a="fecharFolha">Cancelar</button>`);
      case "recomecarSim": D.plano.feitos = {}; D.plano.passos = {}; salvar(); fecharFolha(); aviso("Jornada recomeçada. Dia 1 liberado."); vistas = []; return render();
      case "apagar": return folha(`<h2>Apagar tudo deste celular?</h2><p class="sub">Some o diário, os pedidos e a jornada deste aparelho. Isso não mexe no seu acesso e não dá para desfazer.</p><button class="btn sec" style="border-color:var(--alerta);color:var(--alerta)" data-a="apagarSim">Apagar tudo</button><button class="link" data-a="fecharFolha">Cancelar</button>`);
      case "apagarSim": { const conta = D.conta; D = PADRAO(); D.conta = conta; salvar(); vistas = []; return render(); }
    }
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  if ("speechSynthesis" in window) speechSynthesis.getVoices();
  history.replaceState({ n: 0 }, "");
  render();
  reconferir(false);
})();
