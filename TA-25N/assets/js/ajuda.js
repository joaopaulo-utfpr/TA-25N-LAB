/* Ajuda contextual: conteúdo local, sem alterar parâmetros nem registros. */
(function () {
  'use strict';
  let dialog = null;
  let opener = null;
  const content = {
  "origin": {
    "title": "Ajuda: origem, condições e padrão",
    "body": "<p>Preencha os dados da calibração realizada.</p>\n<dl><dt>Equipamento de origem e série</dt><dd>Calibrador usado no ensaio e seu número de série.</dd>\n<dt>Data da calibração</dt><dd>Data das medições. O preenchimento é obrigatório.</dd>\n<dt>Responsável pela Calibração</dt><dd>Pessoa responsável pela execução do ensaio.</dd>\n<dt>Padrão utilizado</dt><dd>Instrumento ou sistema de referência usado na comparação.</dd>\n<dt>Temperatura ambiente</dt><dd>Temperatura do ambiente observada durante o ensaio.</dd>\n<dt>Observações</dt><dd>Outras informações relevantes para compreender a calibração.</dd></dl>"
  },
  "criteria": {
    "title": "Ajuda: critério de aceitação e siglas",
    "body": "<p>A tolerância define o desvio permitido em cada ponto. A regra de decisão determina como o resultado é avaliado.</p>\n<h3>Siglas</h3><dl>\n<dt>Span</dt><dd>Diferença entre o máximo e o mínimo da faixa calibrada. De 70 a 120 °C, o span é 50 °C.</dd>\n<dt>E e |E|</dt><dd>E é o desvio: valor encontrado menos o valor esperado. |E| é o tamanho do desvio, sem considerar o sinal.</dd>\n<dt>T e ±</dt><dd>T é a tolerância; ± indica os limites acima e abaixo do esperado.</dd></dl>\n<h3>Modos de tolerância</h3><dl>\n<dt>% do span</dt><dd>T = (máxima − mínima) × percentual ÷ 100. De 70 a 120 °C, com 0,5%, T = ±0,25 °C. Se o arquivo contiver tolerância individual para um ponto, ela tem prioridade nesse modo.</dd>\n<dt>Fórmula: span ÷ 3 ÷ 2</dt><dd>T = (máxima − mínima) ÷ 3 ÷ 2. De 70 a 120 °C, T = ±8,333… °C. O cálculo usa o valor completo, embora a tela o arredonde. Esse modo prevalece sobre tolerâncias individuais importadas.</dd>\n<dt>Critério original</dt><dd>Relatórios com outro modo mantêm seu cálculo até você selecionar um dos modos disponíveis.</dd></dl>\n<h3>Regras de decisão</h3><dl>\n<dt>Aceitação simples: |E| ≤ T</dt><dd>Compara o tamanho do desvio com a tolerância de cada ponto.</dd></dl>"
  },
  "mapping": {
    "title": "Ajuda: mapeamento das colunas",
    "body": "<p>Associe as colunas do arquivo às informações do ensaio e confira os pontos identificados.</p>\n<dl><dt>Referência</dt><dd>Coluna com o valor de referência do ensaio.</dd>\n<dt>Valor encontrado</dt><dd>Coluna com a leitura do instrumento. Deve ser diferente da coluna de referência.</dd>\n<dt>Sentido</dt><dd>Coluna opcional que indica subida ou descida. A lista mostra colunas com nomes ou valores reconhecidos como sentido. O programa também pode reconhecer o sentido em outras colunas da linha.</dd>\n<dt>Sentido padrão</dt><dd>Usado quando o sentido não é identificado na linha.</dd>\n<dt>Estabilidade</dt><dd>Coluna opcional para guardar a estabilidade informada no arquivo.</dd>\n<dt>Não usar</dt><dd>Deixa um campo opcional sem coluna. Referência e valor encontrado são obrigatórios.</dd></dl>\n<p>Ao alterar o mapeamento, os pontos são reconstruídos a partir do arquivo e as edições manuais ainda não salvas são perdidas. Faça o mapeamento antes de editar os pontos.</p>\n<p>Se o arquivo tiver uma coluna de valor esperado reconhecida automaticamente, ela poderá ser usada no cálculo do desvio. Caso contrário, na análise direta, o desvio usa a referência. Por exemplo, 50,20 °C encontrados para 50,00 °C de referência resultam em +0,20 °C.</p>"
  }
};
  function getDialog() {
    if (dialog) return dialog;
    dialog = document.getElementById('ta-help-dialog') || document.createElement('dialog');
    dialog.id = 'ta-help-dialog';
    dialog.className = 'ta-help-dialog';
    dialog.setAttribute('aria-labelledby', 'ta-help-title');
    dialog.addEventListener('close', function () {
      if (opener && opener.isConnected) opener.focus();
      opener = null;
    });
    if (!dialog.isConnected) document.body.appendChild(dialog);
    return dialog;
  }
  function show(topic, trigger) {
    const page = content[topic];
    if (!page) return;
    const target = getDialog();
    if (!target.open) opener = trigger;
    target.innerHTML = '<div class="ta-help-head"><h2 id="ta-help-title" tabindex="-1">' + page.title + '</h2><button type="button" class="ta-help-close" data-help-close aria-label="Fechar ajuda"><span>Fechar</span><span class="ta-help-close-icon" aria-hidden="true">×</span></button></div>' +
      '<nav class="ta-help-topics" aria-label="Assuntos da ajuda">' +
      [['origin', 'Origem e condições'], ['criteria', 'Critério e siglas'], ['mapping', 'Mapeamento das colunas']].map(function (item) {
        return '<button type="button" data-help-topic="' + item[0] + '" aria-pressed="' + (topic === item[0]) + '">' + item[1] + '</button>';
      }).join('') + '</nav>' +
      '<div class="ta-help-body">' + page.body + '</div><div class="ta-help-foot"><span>Pressione Esc ou use Fechar para voltar à seção.</span><button type="button" class="btn btn-primary" data-help-close>Fechar ajuda</button></div>';
    if (!target.open) target.showModal();
    target.querySelector('#ta-help-title').focus();
  }
  document.addEventListener('click', function (event) {
    const button = event.target.closest('[data-help-topic]');
    if (button) { event.preventDefault(); show(button.dataset.helpTopic, button); return; }
    if (event.target.closest('[data-help-close]') && dialog && dialog.open) dialog.close();
  });
})();
