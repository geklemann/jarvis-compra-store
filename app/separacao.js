// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Separação do dia pela data de ENVIO, não pela da venda (QA da Compra Store, item 1). Regra pura, usada pela lista de
// separação (estoque2.js) e pelas etiquetas (expedicao.js), sobre os campos que a sincronização grava em
// orders.external (supabase/functions/_shared/envio.ts): envio_status, envio_ate, liberar_em, envio_tipo e pago_em.
//  - Pedido sem a situação do envio (Bling, importado, canal sem leitura do envio, ou lido antes desta mudança): como
//    antes, entra só no dia da venda.
//  - Full (envio_tipo "fulfillment"): não passa pelo depósito da loja, fica fora.
//  - Cancelado ou em cancelamento: fora.
//  - Agendado (liberar_em depois do dia): fica na lista "Agendados" (reservado), e entra no dia em que a etiqueta libera.
//  - Em aberto (aguardando, pronto, impresso): o dia de envio é o limite do Mercado Livre (envio_ate, o SLA, que já
//    traz o corte do dia); nos outros canais, o dia do pagamento (sai no mesmo dia; o horário de corte é o item 2),
//    nunca depois do envio_ate. Hoje e nos dias à frente entram os em aberto até aquele dia (o que ficou de ontem vem
//    no topo, como atrasado); num dia passado, os daquele dia (o histórico, já despachados ou não).
(()=>{
const ABERTO=['aguardando','agendado','pronto','impresso'];
const FORA=['cancelado','em_cancelamento'];
const dia=v=>{if(!v)return null;const t=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(t))return t;const ms=Date.parse(t);return isNaN(ms)?null:new Date(ms-3*3600e3).toISOString().slice(0,10)};
const min=(a,b)=>!a?b:!b?a:a<b?a:b;
/** O dia em que o pedido deve sair do depósito (null: sem a situação do envio). */
function diaEnvio(o){const e=o.external||{};if(!e.envio_status)return null;
 if(o.platform==='Mercado Livre')return e.envio_ate||dia(e.pago_em)||o.date;
 return min(dia(e.pago_em)||o.date,e.envio_ate)}
/** Pedidos da separação do dia D: { lista: [{ o, dia, atrasado }], agendados: [{ o, liberar }], full }. */
function doDia(orders,D,{hoje,canal='',cancelado=()=>false}={}){hoje=hoje||new Date().toLocaleDateString('sv-SE');
 const lista=[],agendados=[];let full=0;
 for(const o of orders||[]){if(canal&&o.platform!==canal)continue;if(cancelado(o))continue;const e=o.external||{},st=e.envio_status;
  if(!st){if(o.date===D)lista.push({o,dia:o.date,atrasado:false});continue}
  if(FORA.includes(st))continue;
  if(e.envio_tipo==='fulfillment'){if(diaEnvio(o)===D)full++;continue}
  const d=diaEnvio(o),aberto=ABERTO.includes(st);
  if(D>=hoje){if(!aberto)continue;if(e.liberar_em&&e.liberar_em>D){agendados.push({o,liberar:e.liberar_em});continue}if(d<=D)lista.push({o,dia:d,atrasado:d<hoje})}
  else if(d===D)lista.push({o,dia:d,atrasado:false})}
 lista.sort((a,b)=>(b.atrasado-a.atrasado)||String(a.dia).localeCompare(String(b.dia)));
 agendados.sort((a,b)=>String(a.liberar).localeCompare(String(b.liberar)));
 return {lista,agendados,full}}
window.Separacao={doDia,diaEnvio,ABERTO};
})();
