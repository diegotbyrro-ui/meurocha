// R99 - Disponibilidade no site público: DESLIGADA por enquanto (pedido da Rocha).
// O espelho de vendas fica só no portal (painel da equipe). Com isto em false:
//   - o botão "Disponibilidade" some da apresentação do Easy Rota do Mar;
//   - a página /experiencia/easy-rota-do-mar/disponibilidade responde "não encontrada";
//   - a API pública /api/publico/espelho/* responde 404 (nenhum dado sai sem login).
// Para abrir ao público no futuro, troque para true e publique.
/** @type {boolean} */
export const DISPONIBILIDADE_PUBLICA = false;
