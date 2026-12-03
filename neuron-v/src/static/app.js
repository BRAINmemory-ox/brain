/* NEURON V · simple, didactic, multi-language console */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const I18N = {
    es: {
      'nav.connect': 'Conectar', 'nav.connectSub': 'tu API a tus agentes',
      'nav.keys': 'Claves', 'nav.keysSub': 'tus cupos gratis',
      'nav.play': 'Probar', 'nav.state': 'Estado',
      'title.connect': 'Conectar', 'title.connectSub': 'Copiá esto en tu agente y listo',
      'title.keys': 'Claves', 'title.keysSub': 'Pegá tus cupos gratis',
      'title.playground': 'Probar', 'title.playgroundSub': 'Escribí y mirá qué motor responde',
      'title.overview': 'Estado', 'title.overviewSub': 'Cómo está NEURON V ahora',
      'top.refresh': 'Actualizar', 'top.token': 'Token',
      'common.copy': 'Copiar', 'common.save': 'Guardar', 'common.delete': 'Borrar',
      'common.models': '{n} modelos', 'common.modelsShort': 'modelos',
      'common.yes': 'sí', 'common.no': 'no',
      'connect.h1': 'Copiá el endpoint en tu agente',
      'connect.lead': 'Funciona con Claude Code, Codex, Cursor, Cline o cualquier app compatible con OpenAI.',
      'connect.model': 'Modelo', 'connect.key': 'API key', 'connect.net': 'Desde tu red',
      'connect.free': 'libre', 'connect.withToken': 'con token', 'connect.localOnly': 'solo local',
      'connect.h2': 'Elegí tu agente', 'connect.h3': 'Si te pide un token',
      'connect.lead3': 'Solo hace falta si te conectás desde otra máquina. En tu PC no se pide.',
      'connect.see': 'Ver token', 'connect.new': 'Generar uno nuevo',
      'keys.h1': 'Tus claves gratis',
      'keys.lead': 'Pegá la clave de cada casa. Se guarda en tu computadora y no se comparte.',
      'keys.show': 'Ver las vacías', 'keys.summary': '{n} de {m} cargadas',
      'keys.loaded': 'cargada', 'keys.empty': 'sin cargar', 'keys.where': '¿dónde la consigo?',
      'keys.get': 'Obtener API',
      'keys.paste': 'Pegá la clave acá',
      'keys.none': 'Todavía no cargaste ninguna: activá "Ver las vacías" para empezar.',
      'play.h1': 'Habla con NEURON V',
      'play.lead': 'Escribí abajo y mirá qué motor responde. Si uno se queda sin cupo, entra otro.',
      'play.chip1': '¿Qué es?', 'play.chip2': 'Código', 'play.chip3': 'Chiste',
      'play.ph': 'Escribí acá. Enter envía.', 'play.live': 'En vivo',
      'play.stop': 'Parar', 'play.send': 'Enviar',
      'play.thinking': 'pensando…', 'play.stopped': 'detenido', 'play.error': 'error',
      'play.empty': '(respuesta vacía)', 'play.attempts': '{n} intento(s)',
      'play.last': 'Última: {m} · {ms} ms',
      'state.tps': 'Tokens por segundo', 'state.models': 'Modelos disponibles',
      'state.engines': 'Motores conectados', 'state.enginesTitle': 'Motores',
      'state.maint': 'Mantenimiento', 'state.warm': 'Calentar motores',
      'state.cache': 'Vaciar caché', 'state.blocks': 'Limpiar bloqueos',
      'state.noEngines': 'Todavía no hay motores listos. Cargá una clave.',
      'state.tokensToday': '{n} tokens hoy', 'state.noUseToday': 'sin uso hoy',
      'state.lastCheck': 'Último chequeo: {a}/{b} motores respondieron.',
      'state.noCheck': 'Todavía no se hizo un chequeo automático.',
      'token.title': 'Token', 'token.note': 'Solo para conectarte desde otra máquina.',
      'toast.copied': 'Copiado', 'toast.saved': 'Guardada', 'toast.deleted': 'Borrada',
      'toast.refreshing': 'Actualizando…', 'toast.done': 'Listo', 'toast.warmed': 'Motores calentados',
      'toast.cache': 'Caché vaciada ({n})', 'toast.blocks': 'Bloqueos limpiados ({n})',
      'toast.newToken': 'Token nuevo', 'toast.pasteFirst': 'Pegá una clave primero',
      'toast.confirmDelete': '¿Borrar esta clave?',
      'toast.confirmRotate': 'Se genera un token nuevo y el anterior deja de servir. ¿Seguir?',
      'toast.error': 'Error', 'toast.updated': 'Actualizado',
    },
    en: {
      'nav.connect': 'Connect', 'nav.connectSub': 'your API to your agents',
      'nav.keys': 'Keys', 'nav.keysSub': 'your free quotas',
      'nav.play': 'Try it', 'nav.state': 'Status',
      'title.connect': 'Connect', 'title.connectSub': 'Copy this into your agent and you are done',
      'title.keys': 'Keys', 'title.keysSub': 'Paste your free quotas',
      'title.playground': 'Try it', 'title.playgroundSub': 'Type and see which engine answers',
      'title.overview': 'Status', 'title.overviewSub': 'How NEURON V is doing now',
      'top.refresh': 'Refresh', 'top.token': 'Token',
      'common.copy': 'Copy', 'common.save': 'Save', 'common.delete': 'Delete',
      'common.models': '{n} models', 'common.modelsShort': 'models',
      'common.yes': 'yes', 'common.no': 'no',
      'connect.h1': 'Copy the endpoint into your agent',
      'connect.lead': 'Works with Claude Code, Codex, Cursor, Cline or any OpenAI-compatible app.',
      'connect.model': 'Model', 'connect.key': 'API key', 'connect.net': 'From your network',
      'connect.free': 'free', 'connect.withToken': 'with token', 'connect.localOnly': 'local only',
      'connect.h2': 'Pick your agent', 'connect.h3': 'If it asks for a token',
      'connect.lead3': 'Only needed when connecting from another machine. Not required on your PC.',
      'connect.see': 'Show token', 'connect.new': 'Generate a new one',
      'keys.h1': 'Your free keys',
      'keys.lead': 'Paste each provider key. It is stored on your computer and never shared.',
      'keys.show': 'Show providers without a key', 'keys.summary': '{n} of {m} providers have a key',
      'keys.loaded': 'loaded', 'keys.empty': 'not loaded', 'keys.where': 'where do I get it?',
      'keys.get': 'Get API key',
      'keys.paste': 'Paste the key here',
      'keys.none': 'No keys yet. Each card below links to where you get that provider key for free.',
      'play.h1': 'Talk to NEURON V',
      'play.lead': 'Type below and see which engine answers. If one runs out of quota, another takes over.',
      'play.chip1': 'What is it?', 'play.chip2': 'Code', 'play.chip3': 'Joke',
      'play.ph': 'Type here. Enter sends.', 'play.live': 'Live',
      'play.stop': 'Stop', 'play.send': 'Send',
      'play.thinking': 'thinking…', 'play.stopped': 'stopped', 'play.error': 'error',
      'play.empty': '(empty response)', 'play.attempts': '{n} attempt(s)',
      'play.last': 'Last: {m} · {ms} ms',
      'state.tps': 'Tokens per second', 'state.models': 'Models available',
      'state.engines': 'Engines connected', 'state.enginesTitle': 'Engines',
      'state.maint': 'Maintenance', 'state.warm': 'Warm up engines',
      'state.cache': 'Clear cache', 'state.blocks': 'Clear blocks',
      'state.noEngines': 'No engines ready yet. Load a key.',
      'state.tokensToday': '{n} tokens today', 'state.noUseToday': 'no use today',
      'state.lastCheck': 'Last check: {a}/{b} engines answered.',
      'state.noCheck': 'No automatic check has run yet.',
      'token.title': 'Token', 'token.note': 'Only needed when connecting from another machine.',
      'toast.copied': 'Copied', 'toast.saved': 'Saved', 'toast.deleted': 'Deleted',
      'toast.refreshing': 'Refreshing…', 'toast.done': 'Done', 'toast.warmed': 'Engines warmed',
      'toast.cache': 'Cache cleared ({n})', 'toast.blocks': 'Blocks cleared ({n})',
      'toast.newToken': 'New token', 'toast.pasteFirst': 'Paste a key first',
      'toast.confirmDelete': 'Delete this key?',
      'toast.confirmRotate': 'A new token will be created and the old one stops working. Continue?',
      'toast.error': 'Error', 'toast.updated': 'Updated',
    },
    pt: {
      'nav.connect': 'Conectar', 'nav.connectSub': 'sua API aos seus agentes',
      'nav.keys': 'Chaves', 'nav.keysSub': 'suas cotas grátis',
      'nav.play': 'Testar', 'nav.state': 'Estado',
      'title.connect': 'Conectar', 'title.connectSub': 'Copie isto no seu agente e pronto',
      'title.keys': 'Chaves', 'title.keysSub': 'Cole suas cotas grátis',
      'title.playground': 'Testar', 'title.playgroundSub': 'Escreva e veja qual motor responde',
      'title.overview': 'Estado', 'title.overviewSub': 'Como está o NEURON V agora',
      'top.refresh': 'Atualizar', 'top.token': 'Token',
      'common.copy': 'Copiar', 'common.save': 'Salvar', 'common.delete': 'Apagar',
      'common.models': '{n} modelos', 'common.modelsShort': 'modelos',
      'common.yes': 'sim', 'common.no': 'não',
      'connect.h1': 'Copie o endpoint no seu agente',
      'connect.lead': 'Funciona com Claude Code, Codex, Cursor, Cline ou qualquer app compatível com OpenAI.',
      'connect.model': 'Modelo', 'connect.key': 'API key', 'connect.net': 'Da sua rede',
      'connect.free': 'livre', 'connect.withToken': 'com token', 'connect.localOnly': 'só local',
      'connect.h2': 'Escolha seu agente', 'connect.h3': 'Se pedir um token',
      'connect.lead3': 'Só é necessário ao conectar de outra máquina. No seu PC não é pedido.',
      'connect.see': 'Ver token', 'connect.new': 'Gerar um novo',
      'keys.h1': 'Suas chaves grátis',
      'keys.lead': 'Cole a chave de cada provedor. Fica no seu computador e não é compartilhada.',
      'keys.show': 'Ver as vazias', 'keys.summary': '{n} de {m} carregadas',
      'keys.loaded': 'carregada', 'keys.empty': 'sem carregar', 'keys.where': 'onde consigo?',
      'keys.get': 'Obter API',
      'keys.paste': 'Cole a chave aqui',
      'keys.none': 'Nada carregado ainda: ative "Ver as vazias" para começar.',
      'play.h1': 'Fale com o NEURON V',
      'play.lead': 'Escreva abaixo e veja qual motor responde. Se um ficar sem cota, outro assume.',
      'play.chip1': 'O que é?', 'play.chip2': 'Código', 'play.chip3': 'Piada',
      'play.ph': 'Escreva aqui. Enter envia.', 'play.live': 'Ao vivo',
      'play.stop': 'Parar', 'play.send': 'Enviar',
      'play.thinking': 'pensando…', 'play.stopped': 'parado', 'play.error': 'erro',
      'play.empty': '(resposta vazia)', 'play.attempts': '{n} tentativa(s)',
      'play.last': 'Última: {m} · {ms} ms',
      'state.tps': 'Tokens por segundo', 'state.models': 'Modelos disponíveis',
      'state.engines': 'Motores conectados', 'state.enginesTitle': 'Motores',
      'state.maint': 'Manutenção', 'state.warm': 'Aquecer motores',
      'state.cache': 'Limpar cache', 'state.blocks': 'Limpar bloqueios',
      'state.noEngines': 'Nenhum motor pronto ainda. Carregue uma chave.',
      'state.tokensToday': '{n} tokens hoje', 'state.noUseToday': 'sem uso hoje',
      'state.lastCheck': 'Última checagem: {a}/{b} motores responderam.',
      'state.noCheck': 'Nenhuma checagem automática ainda.',
      'token.title': 'Token', 'token.note': 'Só para conectar de outra máquina.',
      'toast.copied': 'Copiado', 'toast.saved': 'Salva', 'toast.deleted': 'Apagada',
      'toast.refreshing': 'Atualizando…', 'toast.done': 'Pronto', 'toast.warmed': 'Motores aquecidos',
      'toast.cache': 'Cache limpo ({n})', 'toast.blocks': 'Bloqueios limpos ({n})',
      'toast.newToken': 'Token novo', 'toast.pasteFirst': 'Cole uma chave primeiro',
      'toast.confirmDelete': 'Apagar esta chave?',
      'toast.confirmRotate': 'Um token novo será criado e o antigo para de funcionar. Continuar?',
      'toast.error': 'Erro', 'toast.updated': 'Atualizado',
    },
    zh: {
      'nav.connect': '连接', 'nav.connectSub': '把 API 接到你的智能体',
      'nav.keys': '密钥', 'nav.keysSub': '你的免费额度',
      'nav.play': '试用', 'nav.state': '状态',
      'title.connect': '连接', 'title.connectSub': '复制到智能体即可使用',
      'title.keys': '密钥', 'title.keysSub': '粘贴你的免费额度',
      'title.playground': '试用', 'title.playgroundSub': '输入后看看哪个引擎回答',
      'title.overview': '状态', 'title.overviewSub': 'NEURON V 当前情况',
      'top.refresh': '刷新', 'top.token': '令牌',
      'common.copy': '复制', 'common.save': '保存', 'common.delete': '删除',
      'common.models': '{n} 个模型', 'common.modelsShort': '个模型',
      'common.yes': '是', 'common.no': '否',
      'connect.h1': '把端点复制到你的智能体',
      'connect.lead': '适用于 Claude Code、Codex、Cursor、Cline 或任何兼容 OpenAI 的应用。',
      'connect.model': '模型', 'connect.key': 'API 密钥', 'connect.net': '来自局域网',
      'connect.free': '无需令牌', 'connect.withToken': '需要令牌', 'connect.localOnly': '仅本机',
      'connect.h2': '选择你的智能体', 'connect.h3': '如果要令牌',
      'connect.lead3': '只有从另一台电脑连接时才需要。本机不需要。',
      'connect.see': '查看令牌', 'connect.new': '生成新令牌',
      'keys.h1': '你的免费密钥',
      'keys.lead': '粘贴各家的密钥。只保存在你的电脑上，不会共享。',
      'keys.show': '显示空白的', 'keys.summary': '已加载 {n} / {m}',
      'keys.loaded': '已加载', 'keys.empty': '未加载', 'keys.where': '在哪里获取？',
      'keys.get': '获取 API',
      'keys.paste': '在这里粘贴密钥',
      'keys.none': '还没有加载：打开“显示空白的”开始。',
      'play.h1': '和 NEURON V 对话',
      'play.lead': '在下面输入，看看哪个引擎回答。某个额度用尽时，另一个会接上。',
      'play.chip1': '这是什么？', 'play.chip2': '代码', 'play.chip3': '笑话',
      'play.ph': '在这里输入。回车发送。', 'play.live': '实时',
      'play.stop': '停止', 'play.send': '发送',
      'play.thinking': '思考中…', 'play.stopped': '已停止', 'play.error': '错误',
      'play.empty': '（空回答）', 'play.attempts': '{n} 次尝试',
      'play.last': '最近：{m} · {ms} 毫秒',
      'state.tps': '每秒令牌', 'state.models': '可用模型',
      'state.engines': '已连接引擎', 'state.enginesTitle': '引擎',
      'state.maint': '维护', 'state.warm': '预热引擎',
      'state.cache': '清空缓存', 'state.blocks': '清除封锁',
      'state.noEngines': '还没有可用引擎。加载一个密钥。',
      'state.tokensToday': '今日 {n} 令牌', 'state.noUseToday': '今日未使用',
      'state.lastCheck': '上次检查：{a}/{b} 个引擎有响应。',
      'state.noCheck': '还没有自动检查。',
      'token.title': '令牌', 'token.note': '仅从另一台电脑连接时需要。',
      'toast.copied': '已复制', 'toast.saved': '已保存', 'toast.deleted': '已删除',
      'toast.refreshing': '正在刷新…', 'toast.done': '完成', 'toast.warmed': '引擎已预热',
      'toast.cache': '缓存已清空（{n}）', 'toast.blocks': '封锁已清除（{n}）',
      'toast.newToken': '新令牌', 'toast.pasteFirst': '请先粘贴密钥',
      'toast.confirmDelete': '删除这个密钥？',
      'toast.confirmRotate': '将生成新令牌，旧令牌失效。继续？',
      'toast.error': '错误', 'toast.updated': '已更新',
    },
  };

  const EXTRA_I18N = {
    es: {
      'agents.title': 'Abrí Claude Code o Codex',
      'agents.lead': 'Se instalan si faltan, se actualizan si hay versión nueva y se abren usando Brain. Siempre con el modelo neuron.',
      'agents.others': 'Otros agentes',
      'agents.othersLead': 'Cursor, DeepSeek, Cline o cualquier SDK: copiá estos datos.',
      'connect.endpoint': 'Endpoint',
      'agents.installOpen': 'Instalar y abrir',
      'agents.updateOpen': 'Actualizar y abrir',
      'agents.open': 'Abrir',
      'agents.notInstalled': 'no instalado',
      'agents.installing': 'Instalando…',
      'agents.updating': 'Actualizando…',
      'agents.opening': 'Abriendo…',
      'agents.started': 'Listo: se abrió en una terminal',
      'agents.failed': 'No se pudo',
      'agents.onlyLocal': 'Solo se puede abrir desde esta PC.',
    },
    en: {
      'agents.title': 'Open Claude Code or Codex',
      'agents.lead': 'They install if missing, update if a new version exists, and open using Brain. Always with the neuron model.',
      'agents.others': 'Other agents',
      'agents.othersLead': 'Cursor, DeepSeek, Cline or any SDK: copy these values.',
      'connect.endpoint': 'Endpoint',
      'agents.installOpen': 'Install and open',
      'agents.updateOpen': 'Update and open',
      'agents.open': 'Open',
      'agents.notInstalled': 'not installed',
      'agents.installing': 'Installing…',
      'agents.updating': 'Updating…',
      'agents.opening': 'Opening…',
      'agents.started': 'Done: opened in a terminal',
      'agents.failed': 'Failed',
      'agents.onlyLocal': 'Only available from this PC.',
    },
    pt: {
      'agents.title': 'Abrir Claude Code ou Codex',
      'agents.lead': 'Instalam se faltarem, atualizam se houver versão nova e abrem usando o Brain. Sempre com o modelo neuron.',
      'agents.others': 'Outros agentes',
      'agents.othersLead': 'Cursor, DeepSeek, Cline ou qualquer SDK: copie estes dados.',
      'connect.endpoint': 'Endpoint',
      'agents.installOpen': 'Instalar e abrir',
      'agents.updateOpen': 'Atualizar e abrir',
      'agents.open': 'Abrir',
      'agents.notInstalled': 'não instalado',
      'agents.installing': 'Instalando…',
      'agents.updating': 'Atualizando…',
      'agents.opening': 'Abrindo…',
      'agents.started': 'Pronto: abriu em um terminal',
      'agents.failed': 'Não foi possível',
      'agents.onlyLocal': 'Só disponível neste PC.',
    },
    zh: {
      'agents.title': '打开 Claude Code 或 Codex',
      'agents.lead': '未安装会安装，有新版本会更新，并用 Brain 打开。始终使用 neuron 模型。',
      'agents.others': '其他智能体',
      'agents.othersLead': 'Cursor、DeepSeek、Cline 或任何 SDK：复制这些数据。',
      'connect.endpoint': '端点',
      'agents.installOpen': '安装并打开',
      'agents.updateOpen': '更新并打开',
      'agents.open': '打开',
      'agents.notInstalled': '未安装',
      'agents.installing': '安装中…',
      'agents.updating': '更新中…',
      'agents.opening': '打开中…',
      'agents.started': '完成：已在终端打开',
      'agents.failed': '失败',
      'agents.onlyLocal': '仅可在此电脑上打开。',
    },
  };

  for (const [code, table] of Object.entries(EXTRA_I18N)) {
    Object.assign(I18N[code], table);
  }

  const LANGS = ['es', 'en', 'pt', 'zh'];
  let lang = localStorage.getItem('neuron.lang');
  if (!LANGS.includes(lang)) lang = 'en';

  function t(key, vars = {}) {
    const table = I18N[lang] || I18N.es;
    let text = table[key] ?? I18N.en[key] ?? I18N.es[key] ?? key;
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  }

  const state = {
    status: null,
    metrics: null,
    connect: null,
    view: 'connect',
    chat: [],
    busy: false,
    abort: null,
    showAllKeys: true,
    agents: [],
    agentsLocal: false,
  };

  const PROVIDER_NAMES = {
    cerebras: 'Cerebras', groq: 'Groq', gemini: 'Google Gemini', mistral: 'Mistral',
    nvidia: 'NVIDIA', openrouter: 'OpenRouter', kilo: 'Kilo', zen: 'OpenCode Zen',
    deepinfra: 'DeepInfra', sambanova: 'SambaNova', fireworks: 'Fireworks', xai: 'xAI',
    ollama: 'Ollama',
  };

  const SNIPPET_TITLES = {
    es: { 'generic': 'Genérico (compatible OpenAI)', 'ollama': 'Herramientas tipo Ollama', 'openai': 'OpenAI SDK (Python / Bots)', 'curl': 'curl', 'lan': 'Desde otro equipo de tu red / WSL' },
    en: { 'generic': 'Generic (OpenAI-compatible)', 'ollama': 'Ollama-style tools', 'openai': 'OpenAI SDK (Python / Bots)', 'curl': 'curl', 'lan': 'From another machine / WSL' },
    pt: { 'generic': 'Genérico (compatível com OpenAI)', 'ollama': 'Ferramentas tipo Ollama', 'openai': 'OpenAI SDK (Python / Bots)', 'curl': 'curl', 'lan': 'De outra máquina / WSL' },
    zh: { 'generic': '通用（OpenAI 兼容）', 'ollama': 'Ollama 工具', 'openai': 'OpenAI SDK（Python / Bots）', 'curl': 'curl', 'lan': '来自另一台电脑 / WSL' },
  };
  const AGENT_LOGOS = {
    claude:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z"/></svg>',
    codex:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>',
  };

  const KEY_INFO = {
    CEREBRAS_API_KEY: ['Cerebras', 'https://cloud.cerebras.ai/'],
    GROQ_API_KEY: ['Groq', 'https://console.groq.com/keys'],
    GEMINI_API_KEY: ['Google Gemini', 'https://aistudio.google.com/app/apikey'],
    MISTRAL_API_KEY: ['Mistral', 'https://console.mistral.ai/api-keys/'],
    NVIDIA_API_KEY: ['NVIDIA', 'https://build.nvidia.com/'],
    OPENROUTER_API_KEY: ['OpenRouter', 'https://openrouter.ai/keys'],
    XAI_API_KEY: ['xAI', 'https://console.x.ai/'],
    KILO_API_KEY: ['Kilo', 'https://app.kilo.ai'],
    OPENCODE_API_KEY: ['OpenCode Zen', 'https://opencode.ai/auth'],
    DEEPINFRA_API_KEY: ['DeepInfra', 'https://deepinfra.com/dash/api_keys'],
    SAMBANOVA_API_KEY: ['SambaNova', 'https://cloud.sambanova.ai/apis'],
    FIREWORKS_API_KEY: ['Fireworks', 'https://fireworks.ai/account/api-keys'],
    COHERE_API_KEY: ['Cohere', 'https://dashboard.cohere.com/api-keys'],
    TOGETHER_API_KEY: ['Together', 'https://api.together.ai/settings/api-keys'],
  };

  /* ───────── helpers ───────── */

  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const num = (v, d = 0) =>
    Number.isFinite(Number(v)) ? Number(v).toLocaleString(lang === 'zh' ? 'zh-CN' : lang, { maximumFractionDigits: d, minimumFractionDigits: d }) : '—';

  function toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`.trim();
    el.textContent = text;
    $('#toasts').append(el);
    setTimeout(() => {
      el.style.transition = 'opacity .2s';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 220);
    }, 2800);
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'content-type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* no json */
    }
    if (!res.ok) throw new Error(json?.error?.message || json?.message || `HTTP ${res.status}`);
    return json;
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    toast(t('toast.copied'), 'ok');
  }

  /* ───────── language ───────── */

  function applyLanguage(next) {
    lang = LANGS.includes(next) ? next : 'en';
    localStorage.setItem('neuron.lang', lang);
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;

    $$('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    $$('[data-i18n-ph]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh);
    });
    $$('.lang-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.lang === lang));

    if (state.status) {
      $('#side-status').textContent = t('common.models', { n: state.status.totals?.routableFree ?? 0 });
    }

    paintTitle();
    if (state.view === 'keys') renderKeys();
    if (state.view === 'connect') renderConnect();
    if (state.view === 'overview') renderOverview();
    if (state.view === 'playground') paintLastRun();
  }

  function paintTitle() {
    const view = state.view;
    $('#page-title').textContent = t(`title.${view}`);
    $('#page-sub').textContent = t(`title.${view}Sub`);
  }

  let lastRunText = '';

  function paintLastRun() {
    $('#last-run').textContent = lastRunText || '—';
  }

  /* ───────── navigation ───────── */

  const VIEWS = ['connect', 'keys', 'playground', 'overview'];

  function route() {
    const wanted = location.hash.replace(/^#\/?/, '') || 'connect';
    const view = VIEWS.includes(wanted) ? wanted : 'connect';
    state.view = view;

    $$('.view').forEach((el) => {
      el.hidden = el.id !== `view-${view}`;
    });
    $$('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.view === view));
    paintTitle();
    window.scrollTo({ top: 0 });

    if (view === 'keys') renderKeys();
    if (view === 'connect') {
      renderConnect();
      loadAgents();
    }
    if (view === 'overview') renderOverview();
    if (view === 'playground') paintLastRun();
  }

  window.addEventListener('hashchange', route);

  /* ───────── data ───────── */

  async function loadStatus() {
    try {
      state.status = await api('/api/status');
      const s = state.status;
      $('#side-dot').className = 'dot ok';
      $('#side-status').textContent = t('common.models', { n: s.totals?.routableFree ?? 0 });
      $('#side-version').textContent = `v${s.version}`;
      if (state.view === 'overview') renderOverview();
      if (state.view === 'keys') renderKeys();
      if (state.view === 'connect') renderConnect();
    } catch {
      $('#side-dot').className = 'dot bad';
      $('#side-status').textContent = '—';
    }
  }

  async function loadMetrics() {
    try {
      state.metrics = await api('/api/metrics');
      if (state.view === 'overview') renderOverview();
    } catch {
      /* ignore */
    }
  }

  async function loadConnect() {
    if (!state.connect) state.connect = await api('/api/connect');
    return state.connect;
  }

  /* ───────── connect ───────── */

  async function renderConnect() {
    try {
      const data = await loadConnect();
      $('#base-url').textContent = data.baseUrl || 'http://127.0.0.1:8787/v1';
      $('#connect-auth').textContent = data.auth?.required ? t('connect.withToken') : t('connect.free');
      $('#connect-lan').textContent = data.lanUrl ? t('common.yes') : t('connect.localOnly');

      const blocks = Array.isArray(data.blocks) ? data.blocks : [];
      const tabs = $('#snippet-tabs');
      tabs.innerHTML = blocks
        .map((b, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-snippet="${i}" type="button">${esc(SNIPPET_TITLES[lang]?.[b.id] || b.title)}</button>`)
        .join('');

      const show = (index) => {
        const block = blocks[index];
        if (!block) return;
        $('#snippet').textContent = block.content;
        $$('#snippet-tabs .tab').forEach((tab, i) => tab.classList.toggle('active', i === index));
      };
      tabs.onclick = (event) => {
        const btn = event.target.closest('[data-snippet]');
        if (btn) show(Number(btn.dataset.snippet));
      };
      show(0);
    } catch {
      /* no connection: the last state is kept */
    }
  }

  /* ───────── agents (Claude / Codex) ───────── */

  async function loadAgents() {
    try {
      const data = await api('/api/agents');
      state.agents = Array.isArray(data.agents) ? data.agents : [];
      state.agentsLocal = Boolean(data.local);
      $('#agents-endpoint').textContent = data.endpoint || '—';
      $('#agents-auth').textContent = data.tokenConfigured ? 'token' : 'free (loopback)';
      $('#agents-note').textContent = state.agentsLocal ? '' : t('agents.onlyLocal');
      renderAgents();
    } catch (error) {
      $('#agents-grid').innerHTML = `<p class="empty">${esc(error.message)}</p>`;
    }
  }

  function renderAgents() {
    const box = $('#agents-grid');
    if (!state.agents.length) {
      box.innerHTML = '<p class="empty">—</p>';
      return;
    }
    box.innerHTML = state.agents
      .map((agent) => {
        const update = Boolean(agent.updateAvailable);
        const label = !agent.installed
          ? t('agents.installOpen')
          : update
            ? t('agents.updateOpen')
            : t('agents.open');
        const status = !agent.installed
          ? t('agents.notInstalled')
          : update
            ? `${agent.version} → ${agent.latest}`
            : String(agent.version ?? '');
        const cls = !agent.installed ? '' : update ? 'warn' : 'ok';
        return `<article class="agent-card" data-agent="${esc(agent.id)}">
          <div class="agent-head">
            <div class="agent-logo">${AGENT_LOGOS[agent.id] ?? ''}</div>
            <div><div class="agent-name">${esc(agent.name)}</div><div class="agent-state ${cls}">${esc(status)}</div></div>
          </div>
          <div class="agent-actions">
            <button class="btn ${agent.installed && !update ? 'btn-ghost' : 'btn-primary'} btn-sm" data-agent-action="${esc(agent.id)}" ${state.agentsLocal ? '' : 'disabled'}>${esc(label)}</button>
          </div>
        </article>`;
      })
      .join('');
  }

  async function runAgent(id) {
    const agent = state.agents.find((a) => a.id === id);
    const btn = document.querySelector(`[data-agent-action="${CSS.escape(id)}"]`);
    if (!agent || !btn) return;
    const original = btn.textContent;
    btn.disabled = true;
    try {
      if (!agent.installed || agent.updateAvailable) {
        btn.textContent = agent.installed ? t('agents.updating') : t('agents.installing');
        const result = await api(`/api/agents/${id}/install`, {
          method: 'POST',
          headers: { 'x-brain-local': '1' },
        });
        if (!result.ok) throw new Error(result.output || 'install failed');
      }
      btn.textContent = t('agents.opening');
      await api(`/api/agents/${id}/launch`, { method: 'POST', headers: { 'x-brain-local': '1' } });
      toast(t('agents.started'), 'ok');
      setTimeout(loadAgents, 1500);
    } catch (error) {
      toast(`${t('agents.failed')}: ${error.message}`, 'err');
      btn.textContent = original;
      btn.disabled = false;
    }
  }

  /* ───────── keys ───────── */

  function renderKeys() {
    const s = state.status;
    if (!s) return;
    const keys = Array.isArray(s.keys) ? s.keys : [];
    const configured = keys.filter((k) => k.set).length;
    $('#keys-summary').textContent = t('keys.summary', { n: configured, m: keys.length });

    // if there is no key, all of them are shown anyway: never an empty screen
    const visible = (state.showAllKeys || configured === 0) ? keys : keys.filter((k) => k.set);
    const grid = $('#keys-grid');

    if (!visible.length) {
      grid.innerHTML = `<p class="empty">${esc(t('keys.none'))}</p>`;
      return;
    }

    grid.innerHTML = visible
      .map((k) => {
        const [label, home] = KEY_INFO[k.name] || [k.name, ''];
        return `<article class="key-card">
          <div class="key-head">
            <div>
              <div class="key-title">${esc(label)}</div>
              <div class="key-sub">${k.set ? t('keys.loaded') : t('keys.empty')} · <a class="link" href="${esc(home)}" target="_blank" rel="noreferrer">${t('keys.where')}</a></div>
            </div>
            <span class="dot ${k.set ? 'ok' : ''}"></span>
          </div>
          <input class="key-input" type="password" placeholder="${esc(t('keys.paste'))}" data-input="${esc(k.name)}" autocomplete="off">
          <div class="key-actions">
            <button class="btn btn-primary btn-sm" data-save="${esc(k.name)}" type="button">${t('common.save')}</button>
            ${k.set ? `<button class="btn btn-ghost btn-sm" data-delete="${esc(k.name)}" type="button">${t('common.delete')}</button>` : ''}
            ${home ? `<a class="btn btn-ghost btn-sm key-get" href="${esc(home)}" target="_blank" rel="noreferrer" title="${esc(home)}">${t('keys.get')}</a>` : ''}
          </div>
        </article>`;
      })
      .join('');
  }

  /* ───────── status ───────── */

  function renderOverview() {
    const s = state.status;
    const m = state.metrics;
    if (!s) return;

    const ready = (p) => p.keyConfigured || p.worksWithoutKey;
    const providers = (s.providers || []).filter((p) => (p.routable || 0) > 0 && ready(p));

    $('#kpi-tps').textContent = num(m?.last10s?.tokensPerSecond ?? 0, 1);
    $('#kpi-models').textContent = num(s.totals?.routableFree ?? 0);
    $('#kpi-providers').textContent = num(providers.length);

    const health = new Map((s.providerHealth || []).map((h) => [h.provider, h.rate]));
    const quota = new Map((m?.quota?.providers || []).map((q) => [q.provider, q]));
    $('#provider-simple').innerHTML = providers.length
      ? providers
          .map((p) => {
            const rate = health.get(p.id);
            const cls = rate === undefined ? '' : rate >= 0.6 ? 'ok' : rate >= 0.3 ? 'warn' : 'bad';
            const q = quota.get(p.id);
            const used = q?.tokens ? t('state.tokensToday', { n: num(q.tokens) }) : t('state.noUseToday');
            return `<div class="simple-row">
              <span class="dot ${cls || 'ok'}"></span>
              <b>${esc(PROVIDER_NAMES[p.id] || p.label || p.id)}</b>
              <span class="muted">${p.routable} ${t('common.modelsShort')} · ${esc(used)}</span>
            </div>`;
          })
          .join('')
      : `<p class="empty">${esc(t('state.noEngines'))}</p>`;

    const last = s.maintenance?.last;
    $('#maintenance-note').textContent = last
      ? t('state.lastCheck', { a: last.alive, b: last.checked })
      : t('state.noCheck');
  }

  /* ───────── chat ───────── */

  function renderText(text) {
    const safe = esc(text);
    return safe
      .split('```')
      .map((part, i) => {
        if (i % 2 === 1) return `<pre>${part.replace(/^[a-zA-Z0-9_-]*\n/, '')}</pre>`;
        return part.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      })
      .join('');
  }

  function addMessage(role, text) {
    const el = document.createElement('div');
    el.className = `msg msg-${role}`;
    el.innerHTML = `<div class="msg-avatar">${role === 'user' ? 'ME' : 'GV'}</div>
      <div class="msg-body"><div class="msg-meta"></div><div class="msg-text"></div></div>`;
    el.querySelector('.msg-text').innerHTML = role === 'assistant' ? renderText(text) : esc(text);
    $('#chat-log').append(el);
    $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
    return el;
  }

  function setBusy(busy) {
    state.busy = busy;
    $('#btn-send').disabled = busy;
    $('#btn-stop').disabled = !busy;
  }

  function resizePrompt() {
    const el = $('#prompt');
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  async function sendPrompt(event) {
    event?.preventDefault();
    if (state.busy) return;
    const prompt = $('#prompt').value.trim();
    if (!prompt) return;

    state.chat.push({ role: 'user', content: prompt });
    addMessage('user', prompt);
    $('#prompt').value = '';
    resizePrompt();
    $('#chat-empty').hidden = true;

    const bubble = addMessage('assistant', '');
    const textEl = bubble.querySelector('.msg-text');
    const metaEl = bubble.querySelector('.msg-meta');
    metaEl.textContent = t('play.thinking');

    const started = performance.now();
    const controller = new AbortController();
    state.abort = controller;
    setBusy(true);

    try {
      const res = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: 'neuron',
          messages: state.chat,
          stream: $('#stream-toggle').checked,
          temperature: 0.7,
          max_tokens: 1024,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let message = `HTTP ${res.status}`;
        try {
          const data = await res.json();
          message = data?.error?.message || message;
        } catch {
          /* ignore */
        }
        throw new Error(message);
      }

      const servedBy = res.headers.get('x-brain-model') || 'neuron';
      const attempts = res.headers.get('x-brain-attempts') || '1';
      let full = '';

      if (res.body && $('#stream-toggle').checked) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            for (const line of block.split('\n')) {
              if (!line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              if (!data || data === '[DONE]') continue;
              try {
                const chunk = JSON.parse(data);
                const delta = chunk.choices?.[0]?.delta?.content;
                if (typeof delta === 'string' && delta) {
                  full += delta;
                  textEl.innerHTML = renderText(full);
                  $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
                }
              } catch {
                /* incomplete chunk */
              }
            }
          }
        }
      } else {
        const data = await res.json();
        full = data?.choices?.[0]?.message?.content || '';
        textEl.innerHTML = renderText(full);
      }

      const elapsed = Math.round(performance.now() - started);
      metaEl.textContent = `${servedBy} · ${elapsed} ms · ${t('play.attempts', { n: attempts })}`;
      lastRunText = t('play.last', { m: servedBy.split('/').pop(), ms: elapsed });
      paintLastRun();
      if (!full.trim()) textEl.innerHTML = `<span class="muted">${esc(t('play.empty'))}</span>`;
      state.chat.push({ role: 'assistant', content: full });
    } catch (error) {
      if (error.name === 'AbortError') {
        metaEl.textContent = t('play.stopped');
      } else {
        bubble.classList.add('msg-err');
        textEl.textContent = error.message;
        metaEl.textContent = t('play.error');
      }
    } finally {
      setBusy(false);
      state.abort = null;
    }
  }

  /* ───────── actions ───────── */

  async function refresh() {
    try {
      toast(t('toast.refreshing'));
      await api('/api/refresh', { method: 'POST' });
      await Promise.all([loadStatus(), loadMetrics()]);
      toast(t('toast.updated'), 'ok');
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function warm() {
    try {
      await api('/api/maintenance/run', { method: 'POST' });
      setTimeout(loadStatus, 1200);
      toast(t('toast.warmed'), 'ok');
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function clearCache() {
    try {
      const data = await api('/api/cache/clear', { method: 'POST' });
      toast(t('toast.cache', { n: data.removed }), 'ok');
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function clearBlocks() {
    try {
      const data = await api('/api/blocklist/clear', { method: 'POST' });
      toast(t('toast.blocks', { n: data.removed }), 'ok');
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function revealToken() {
    try {
      const data = await api('/api/token/reveal', { method: 'POST', headers: { 'x-brain-local': '1' } });
      $('#token-modal-value').textContent = data.token || '—';
      $('#token-modal-note').textContent = data.weak || '';
      $('#token-modal').showModal();
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function rotateToken() {
    if (!confirm(t('toast.confirmRotate'))) return;
    try {
      const data = await api('/api/token/rotate', { method: 'POST', headers: { 'x-brain-local': '1' } });
      $('#token-modal-value').textContent = data.token;
      $('#token-modal-note').textContent = data.warning || '';
      $('#token-modal').showModal();
      toast(t('toast.newToken'), 'ok');
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function saveKey(name) {
    const input = document.querySelector(`[data-input="${CSS.escape(name)}"]`);
    const value = input?.value?.trim() || '';
    if (!value) {
      toast(t('toast.pasteFirst'), 'err');
      return;
    }
    try {
      await api('/api/keys', { method: 'POST', body: JSON.stringify({ name, value }) });
      input.value = '';
      toast(t('toast.saved'), 'ok');
      setTimeout(loadStatus, 1200);
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  async function deleteKey(name) {
    if (!confirm(t('toast.confirmDelete'))) return;
    try {
      await api(`/api/keys/${encodeURIComponent(name)}`, { method: 'DELETE' });
      toast(t('toast.deleted'), 'ok');
      loadStatus();
    } catch (error) {
      toast(`${t('toast.error')}: ${error.message}`, 'err');
    }
  }

  /* ───────── events ───────── */

  document.addEventListener('click', (event) => {
    const agentBtn = event.target.closest('[data-agent-action]');
    if (agentBtn) {
      runAgent(agentBtn.dataset.agentAction);
      return;
    }
    const langBtn = event.target.closest('[data-lang]');
    if (langBtn) {
      applyLanguage(langBtn.dataset.lang);
      return;
    }
    const copyBtn = event.target.closest('[data-copy]');
    if (copyBtn) {
      const el = document.getElementById(copyBtn.dataset.copy);
      if (el) copy(el.textContent);
      return;
    }
    const save = event.target.closest('[data-save]');
    if (save) return saveKey(save.dataset.save);
    const del = event.target.closest('[data-delete]');
    if (del) return deleteKey(del.dataset.delete);
    const chip = event.target.closest('[data-prompt]');
    if (chip) {
      $('#prompt').value = chip.dataset.prompt;
      resizePrompt();
      $('#prompt').focus();
    }
  });

  $('#composer').addEventListener('submit', sendPrompt);
  $('#prompt').addEventListener('input', resizePrompt);
  $('#prompt').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendPrompt(event);
    }
  });
  $('#btn-stop').addEventListener('click', () => state.abort?.abort());

  $('#btn-refresh').addEventListener('click', refresh);
  $('#btn-warm').addEventListener('click', warm);
  $('#btn-clear-cache').addEventListener('click', clearCache);
  $('#btn-clear-bl').addEventListener('click', clearBlocks);
  $('#btn-token').addEventListener('click', revealToken);
  $('#btn-reveal').addEventListener('click', revealToken);
  $('#btn-rotate').addEventListener('click', rotateToken);
  $('#token-close').addEventListener('click', () => $('#token-modal').close());
  $('#show-all-keys').addEventListener('change', (event) => {
    state.showAllKeys = event.target.checked;
    renderKeys();
  });

  /* ───────── startup ───────── */

  applyLanguage(lang);
  route();
  loadStatus();
  loadMetrics();
  loadConnect().catch(() => {});
  setInterval(() => {
    if (document.hidden) return;
    loadStatus();
    loadMetrics();
  }, 4000);
})();
