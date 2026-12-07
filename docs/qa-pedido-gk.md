<!-- © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md. -->
# Pedido técnico para a GK · QA do Jarvis E-Commerce (Compra Store)

A equipe da Compra Store avaliou o Jarvis e mandou correções e melhorias. O que é só de tela já foi feito neste
repositório (veja "Já resolvido nas telas" no fim). Os itens abaixo precisam de **servidor** (Supabase: sincronização
dos pedidos, funções `integrations` e `faturamento_auto`) e, em alguns casos, de **banco**, que a GK publica.

Os nomes de campos e endpoints dos marketplaces abaixo são a referência de partida: **confirmar na documentação
oficial de cada API antes de implementar**.

---

## 1. Separação pela data de ENVIO, não pela data da venda

**Pedido da equipe:** a lista de separação traz os pedidos *feitos* no dia; precisa trazer os que precisam ser
*enviados* no dia. No Mercado Livre há pedidos com etiqueta liberada só numa data futura ("Para enviar no dia 14 de
dezembro"): devem ficar reservados no estoque e entrar na separação só nesse dia.

**O que falta no pedido (`orders`):** hoje só existe `date` (data da venda). Proposta: gravar no `external` (jsonb, sem
migração) ou em colunas novas:

| Campo | O quê | De onde vem |
|---|---|---|
| `envio_ate` | data limite para postar/despachar | ML: `shipping_option.estimated_handling_limit.date` do envio · Shopee: `ship_by_date` do pedido |
| `liberar_em` | dia em que a etiqueta fica disponível (pedido agendado) | ML: envio `pending` / substatus `buffered`, data em `lead_time.buffering.date` |
| `envio_status` | situação do envio (pronto para enviar, impresso, enviado, entregue, cancelado) | ML: `status`/`substatus` do shipment · Shopee: `order_status` (`READY_TO_SHIP`, `PROCESSED`, `SHIPPED`…) |
| `pago_em` | quando o pagamento foi aprovado | ML: `date_approved` do pagamento · Shopee: `pay_time` |

**Regra que a tela vai usar** (assim que os campos existirem): entram na separação do dia D os pedidos **pagos, não
cancelados e ainda não enviados** com `liberar_em ≤ D` (ou sem `liberar_em`) e `envio_ate ≤ D` ou dentro do corte
(item 2). Atrasados (`envio_ate < D` e não enviados) aparecem no topo. Pedidos agendados ficam numa aba "Agendados".

## 2. Horário de corte por canal

**Pedido da equipe:** no ML, os pedidos feitos até cerca de 12h/12h30 precisam ser postados até 14h30; o horário muda
toda semana e o ideal é ler da API. Na Shopee o padrão é 13h00.

**Proposta:**
- **ML:** ler a agenda de despacho da conta (endpoint de *shipping schedule* do vendedor, por tipo logístico), que
  traz o horário de corte de cada dia. Atualizar uma vez por dia e guardar em `db.gerencial.expedicao.cortes`
  (`{ "Mercado Livre": { "2026-12-08": "12:30" }, … }`).
- **Shopee e demais:** horário configurável em *Configurações › Parâmetros* (padrão 13:00), até haver leitura pela API.
- **Regra:** pedido pago **até** o corte de hoje entra na separação de hoje; pago depois do corte entra na de amanhã
  (se `envio_ate` permitir). A tela mostra o corte de cada canal e quantos pedidos entraram depois dele.

## 3. Reserva de estoque em todos os canais (essencial)

**Pedido da equipe:** todo pedido deve reservar estoque e atualizar o estoque em todos os canais.

**Proposta** (o estoque oficial é o Bling, e é ele quem atualiza os marketplaces):
1. **Configuração no Bling (com a equipe):** todos os pedidos de todos os canais entram como *pedido de venda*, e a
   integração multiloja envia aos marketplaces o **saldo virtual** (físico − reservado), não o físico.
2. **Servidor:** ao receber o pedido pago, garantir que ele reserva estoque no Bling; ao faturar, a reserva vira baixa;
   ao cancelar, libera. Pedidos agendados (item 1) ficam reservados até a data de envio.
3. **Leitura para as telas:** trazer o saldo físico e o virtual do Bling (API v3 de saldos de estoque) para o cadastro
   de produtos, para a tela de Estoque mostrar **Físico / Reservado / Disponível** e usar o disponível no alerta de
   ruptura e nas sugestões de compra.

## 4. Gatilho da NF-e automática

**Pedido da equipe:** a NF-e pode sair quando o pedido é pago (atenção ao fiscal), quando a separação é gerada ou
quando o produto é bipado. A operação não bipa produto.

**Proposta:** nova opção em *Faturamento › Automático* (`db.gerencial.fiscal.fat_auto.gatilho`):
- `pago` — comportamento atual (`faturamento_auto.ts`, a cada 15 min);
- `separacao` — **recomendado**: a rodada emite só para os pedidos da lista de separação do dia (regra dos itens 1 e
  2), no momento em que a lista é gerada/impressa. Menos nota para pedido que acaba cancelado antes do envio.

A tela passa a ter o botão "Gerar separação e faturar" quando o gatilho for `separacao`.

## 5. Etiqueta depois da nota, junto com a DANFE simplificada

**Pedido da equipe:** as etiquetas devem sair depois da nota e agrupadas com a DANFE simplificada, na mesma impressão
sequencial (DANFE + etiqueta do pedido 1, DANFE + etiqueta do pedido 2…), para a expedição colar na caixa.

**Proposta (função `integrations`, ação `etiquetas`):**
- Aceitar só pedidos com **NF-e autorizada**; devolver os demais como "sem nota" (a tela oferece faturar ali mesmo).
- Novo formato `PDF_DANFE`: um PDF único, na ordem pedida, intercalando **DANFE simplificada (10×15) + etiqueta** de
  cada pedido. A DANFE simplificada sai do XML autorizado (gerada no servidor ou pelo provedor da NF-e, se ele
  oferecer).
- **A testar no ML:** com a NF-e enviada ao Mercado Livre antes, a etiqueta do próprio ML pode já vir com a DANFE
  simplificada. Se vier, nesse canal basta garantir a ordem (nota → envio da nota ao ML → etiqueta).

---

## Já resolvido nas telas (neste repositório)

| Item do QA | O que mudou | Arquivos |
|---|---|---|
| Relatórios só por mês | Cabeçalho com **Mês / Dia / Período** (datas livres + atalhos: semana, mês, trimestre, ano). Visão geral, Margem real, Mais vendidos/CRM, Contas a pagar, Notas de entrada, Contas a receber, Venda direta, Contas bancárias e Conciliação filtram pelo período; comparação com o período anterior do mesmo tamanho. Fechamento, contabilidade e metas seguem por mês. | `app/periodo.js` (novo), `app/erp.js`, `app/vendas.js`, `app/margem.js`, `app/crm.js`, `app/financeiro.js`, `app/tesouraria.js`, `app/vendadireta.js`, `app/app.js`, `app/features.js`, `app/style.css` |
| Meta só por canal não aparecia no painel | Sem meta da empresa toda, a meta vira a **soma das metas por canal** (vendas e recebido), no painel inicial, na Visão geral e na tela Metas | `app/metas.js`, `app/resumo.js` |
| Margem nos Mais vendidos | Colunas **Lucro** e **Margem** (mesma conta da Margem real), também na exportação | `app/margem.js`, `app/crm.js` |
| Arquivo da separação com/sem fotos | Impressão própria, sempre **sem foto**: ☐, Local, SKU, Produto, Qtd., com total | `app/estoque2.js` |
| Separação contando errado | Coluna Pedidos conta pedidos diferentes; pedidos cancelados ficam fora da lista e das etiquetas | `app/estoque2.js`, `app/expedicao.js` |
