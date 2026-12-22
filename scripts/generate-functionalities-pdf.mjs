import fs from "node:fs";

const output = new URL("../docs/qa-hub-funcionalidades.pdf", import.meta.url);
const pages = [
  [
    ["cover", "QA Hub"],
    ["subtitle", "Funcionalidades do produto"],
    ["lead", "Visão consolidada dos recursos disponíveis no projeto atualmente."],
    ["section", "O que é o QA Hub"],
    ["para", "O QA Hub organiza projetos de qualidade, cenários de teste e execuções. Cada projeto reúne cenários, resultados e histórico; equipes podem colaborar no mesmo espaço e, quando configurado, publicar relatórios no GitHub."],
    ["section", "Acesso e conta"],
    ["bullet", "Entrar com e-mail e senha."],
    ["bullet", "Criar uma conta com senha e confirmação de senha; o fluxo configurado permite entrar sem confirmação do e-mail."],
    ["bullet", "Solicitar recuperação de senha por e-mail e definir uma nova senha por link."],
    ["bullet", "Sair da conta pela navegação autenticada."],
    ["section", "Navegação e início"],
    ["bullet", "Página inicial de apresentação e páginas HTML de prévia visual do produto."],
    ["bullet", "Navegação autenticada para Visão geral, Projetos e Arquivados, além do acesso ao perfil e às notificações."],
    ["bullet", "Dashboard com projetos ativos e compartilhados, quantidade de cenários e distribuição dos resultados."],
    ["bullet", "Resumo por projeto e lista de projetos recentes; estados vazios orientam a criação do primeiro projeto ou cenário."],
  ],
  [
    ["title", "Projetos e colaboração"],
    ["section", "Gerenciar projetos"],
    ["bullet", "Criar projetos com nome, descrição e link externo opcional."],
    ["bullet", "Editar nome, descrição, link e configurações de integração GitHub."],
    ["bullet", "Abrir a descrição do projeto e acessar o link externo cadastrado."],
    ["bullet", "Acompanhar quantidade de cenários e totais de resultados por projeto."],
    ["bullet", "Filtrar projetos ativos e consultar projetos com falhas."],
    ["bullet", "Arquivar projetos e restaurá-los pela área Arquivados."],
    ["bullet", "Excluir permanentemente um projeto arquivado após confirmar a senha; é necessário remover os membros antes. A exclusão remove cenários e execuções vinculados."],
    ["section", "Compartilhar acesso"],
    ["bullet", "Compartilhar com uma conta QA Hub existente, informando o e-mail cadastrado."],
    ["bullet", "Consultar proprietário e membros com acesso ao projeto."],
    ["bullet", "O proprietário pode remover membros; um membro pode sair do projeto."],
    ["bullet", "Proprietário e membros ativos podem consultar os cenários, criar e editar cenários e registrar execuções."],
    ["bullet", "A propriedade e as ações administrativas do projeto permanecem com o proprietário."],
    ["note", "O acesso compartilhado a um projeto não concede acesso aos outros projetos do proprietário."],
  ],
  [
    ["title", "Cenários e execuções"],
    ["section", "Organizar cenários"],
    ["bullet", "Criar cenários com título, observações e pasta opcional."],
    ["bullet", "Agrupar cenários em pastas como Login, Dashboard ou Interface; cenários sem pasta aparecem em “Sem pasta”."],
    ["bullet", "Editar título, observações e pasta de um cenário."],
    ["bullet", "Consultar os cenários agrupados por pasta e acompanhar os totais do projeto."],
    ["bullet", "Excluir cenários quando as regras do banco permitem; execuções relacionadas podem impedir a exclusão para preservar o histórico."],
    ["section", "Registrar e consultar resultados"],
    ["bullet", "Usar os estados Pendente, Passou e Falhou."],
    ["bullet", "Registrar uma execução com resultado e observações. Cada registro é acrescentado ao histórico do cenário com data, hora e pessoa executora."],
    ["bullet", "Consultar o resultado atual, a última execução e o histórico completo de execuções."],
    ["bullet", "Os totais e indicadores refletem cenários e resultados do projeto; a organização em pastas não exclui itens das métricas gerais."],
    ["note", "O histórico de execuções é mantido como registros individuais. Alterar o status cria um novo registro de execução."],
  ],
  [
    ["title", "Integração com GitHub"],
    ["lead", "Recurso opcional por projeto. Requer conexão OAuth do proprietário, repositório, branch e pasta base configurados."],
    ["section", "Publicação individual"],
    ["bullet", "Ao registrar uma execução, o QA Hub tenta publicar um arquivo Markdown com projeto, cenário, resultado, horário e observações."],
    ["bullet", "O relatório individual é salvo na pasta base configurada, com nome baseado na data da execução e no identificador."],
    ["bullet", "Se a publicação falhar, a execução continua registrada no QA Hub e a tela apresenta uma mensagem de erro."],
    ["section", "Envio consolidado por pasta"],
    ["bullet", "O botão “Enviar históricos” fica no cabeçalho da tela interna do projeto quando o repositório está configurado."],
    ["bullet", "O envio cria um relatório Markdown para cada pasta de testes, com os cenários e todas as execuções disponíveis no momento do envio."],
    ["bullet", "Cenários sem pasta são reunidos em “Sem pasta”; cenários sem execução são incluídos com essa indicação."],
    ["bullet", "Os relatórios são organizados dentro da pasta base, por projeto e pasta de testes. A data e hora UTC identificam o envio; o GitHub registra os commits."],
    ["bullet", "Cada novo envio cria arquivos com novo horário, preservando os envios anteriores."],
    ["note", "Relatórios são arquivos Markdown (.md), exibidos pelo GitHub com títulos, listas e seções. A integração precisa ser configurada no servidor e no Supabase para funcionar."],
  ],
  [
    ["title", "Notificações, perfil e conta"],
    ["section", "Notificações"],
    ["bullet", "O sino mostra avisos de atividade nos projetos compartilhados e a quantidade não lida."],
    ["bullet", "Abrir um aviso leva ao projeto e marca o aviso como lido; também é possível marcar os avisos carregados como lidos."],
    ["bullet", "Atividades incluem entrada e saída de membros, alterações de projeto, mudanças em cenários e execuções."],
    ["bullet", "A lista atualiza ao ser aberta e consulta atualizações periodicamente."],
    ["section", "Perfil"],
    ["bullet", "Editar o nome de exibição, usado no cabeçalho, participantes e notificações; o e-mail aparece quando não há nome salvo."],
    ["bullet", "Enviar foto de perfil JPG, PNG ou WebP de até 5 MB. As fotos ficam em armazenamento público."],
    ["section", "Excluir conta"],
    ["bullet", "Confirmar a exclusão informando a senha atual."],
    ["bullet", "A exclusão remove a conta, projetos de propriedade do usuário, cenários e execuções associados, foto de perfil e acessos compartilhados vinculados."],
    ["section", "Acesso e interface"],
    ["bullet", "Interface em português brasileiro, com tema escuro e adaptação para telas menores."],
    ["bullet", "As permissões de projetos, cenários, execuções e notificações são aplicadas no Supabase por políticas de Row Level Security."],
    ["footer-note", "Este documento descreve o comportamento implementado no código do projeto. Recursos externos, como Supabase e GitHub, dependem da configuração correspondente."],
  ],
];

const width = 595;
const height = 842;
const margin = 48;
const contentWidth = width - margin * 2;
const cp1252Extras = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85],
  [0x2020, 0x86], [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a],
  [0x2039, 0x8b], [0x0152, 0x8c], [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92],
  [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b], [0x0153, 0x9c],
  [0x017e, 0x9e], [0x0178, 0x9f],
]);

function winAnsiBytes(text) {
  return Buffer.from([...text].map((character) => {
    const codePoint = character.codePointAt(0);
    return codePoint <= 255 ? codePoint : cp1252Extras.get(codePoint) ?? 0x3f;
  }));
}

function pdfHex(text) {
  return `<${winAnsiBytes(text).toString("hex").toUpperCase()}>`;
}

function wrap(text, maximumCharacters) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maximumCharacters && line) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}

function textCommand(x, y, size, text, font = "F1", color = "0.10 0.15 0.22") {
  return `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm ${pdfHex(text)} Tj ET\n`;
}

const objects = [];
function addObject(value) {
  objects.push(value);
  return objects.length;
}

const catalogId = addObject("");
const pagesId = addObject("");
const regularFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
const boldFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
const pageReferences = [];

for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
  let content = "";
  content += `0.035 0.07 0.13 rg 0 ${height - 34} ${width} 34 re f\n`;
  content += textCommand(margin, height - 23, 9, "QA HUB  /  FUNCIONALIDADES", "F2", "0.72 0.85 1");
  content += `0.16 0.55 0.88 RG 1 w ${margin} ${height - 48} ${contentWidth} 0 m S\n`;
  let y = height - 84;

  for (const [type, text] of pages[pageIndex]) {
    if (type === "cover") {
      content += textCommand(margin, y, 34, text, "F2", "0.04 0.24 0.42");
      y -= 46;
    } else if (type === "title") {
      content += textCommand(margin, y, 27, text, "F2", "0.04 0.24 0.42");
      y -= 39;
    } else if (type === "subtitle") {
      content += textCommand(margin, y, 18, text, "F2", "0.13 0.44 0.72");
      y -= 30;
    } else if (type === "lead") {
      for (const line of wrap(text, 90)) {
        content += textCommand(margin, y, 11, line, "F1", "0.32 0.39 0.48");
        y -= 16;
      }
      y -= 8;
    } else if (type === "section") {
      y -= 5;
      content += textCommand(margin, y, 15, text, "F2", "0.05 0.29 0.49");
      y -= 22;
    } else if (type === "para") {
      for (const line of wrap(text, 91)) {
        content += textCommand(margin, y, 10.5, line);
        y -= 15;
      }
      y -= 7;
    } else if (type === "bullet") {
      const lines = wrap(text, 86);
      content += textCommand(margin, y, 10, "•", "F2", "0.12 0.52 0.78");
      for (const line of lines) {
        content += textCommand(margin + 15, y, 10, line);
        y -= 14;
      }
      y -= 4;
    } else if (type === "note") {
      y -= 2;
      for (const line of wrap(text, 86)) {
        content += textCommand(margin + 5, y, 9.5, line, "F1", "0.28 0.40 0.52");
        y -= 14;
      }
      y -= 7;
    } else if (type === "footer-note") {
      y -= 5;
      content += `0.92 0.96 0.99 rg ${margin} ${y - 23} ${contentWidth} 42 re f\n`;
      wrap(text, 85).forEach((line, index) => {
        content += textCommand(margin + 10, y - 5 - index * 13, 8.5, line, "F1", "0.30 0.39 0.48");
      });
    }
    if (y < 55) throw new Error(`Conteúdo excedeu a página ${pageIndex + 1}.`);
  }

  content += `0.80 0.85 0.90 RG 0.5 w ${margin} 40 m ${width - margin} 40 l S\n`;
  content += textCommand(margin, 25, 8, "QA Hub  •  Visão geral das funcionalidades", "F1", "0.42 0.49 0.57");
  content += textCommand(width - margin - 34, 25, 8, `${pageIndex + 1} / ${pages.length}`, "F2", "0.42 0.49 0.57");

  const stream = Buffer.from(content, "latin1");
  const streamId = addObject(`<< /Length ${stream.length} >>\nstream\n${stream.toString("latin1")}\nendstream`);
  const pageId = addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${streamId} 0 R >>`);
  pageReferences.push(`${pageId} 0 R`);
}

objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageReferences.join(" ")}] /Count ${pageReferences.length} >>`;

let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
const offsets = [0];
for (let index = 0; index < objects.length; index += 1) {
  offsets.push(Buffer.byteLength(pdf, "latin1"));
  pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
}
const xrefOffset = Buffer.byteLength(pdf, "latin1");
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (let index = 1; index < offsets.length; index += 1) {
  pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
}
pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
fs.writeFileSync(output, Buffer.from(pdf, "latin1"));
console.log(`PDF criado: ${output.pathname}`);
