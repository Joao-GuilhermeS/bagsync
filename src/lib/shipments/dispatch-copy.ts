export type DispatchStatus="a_entregar"|"entregue"|"estornado";

export function dispatchResultMessage(status:DispatchStatus|null,complement=false){
 if(status==="a_entregar")return complement
  ?"Complemento enviado à rota e vinculado ao romaneio original."
  :"Romaneio enviado à rota para entrega.";
 if(status==="entregue")return "Entrega já confirmada na facção.";
 if(status==="estornado")return "Romaneio estornado; o registro permanece no histórico.";
 return complement
  ?"Checklist do complemento salvo sem quantidades enviadas; nenhum card de rota foi criado."
  :"Checklist salvo sem quantidades enviadas. Nenhum romaneio foi liberado para a rota.";
}

export function submissionHistoryMessage(status:DispatchStatus|null){
 if(status==="estornado")return "Romaneio estornado; registro preservado no histórico.";
 if(status==="entregue")return "Entrega confirmada na facção.";
 if(status==="a_entregar")return "Romaneio aguardando entrega na rota.";
 return "Conferência registrada sem quantidades enviadas; nenhum romaneio foi liberado para a rota.";
}

export function checklistPdfNotice(isReversed:boolean,hasInventoryOperation:boolean,hasPositiveQuantity:boolean){
 if(isReversed)return {title:"ENVIO ESTORNADO",detail:"Documento original preservado. Este envio foi estornado e não representa uma saída válida."};
 if(hasInventoryOperation)return null;
 return hasPositiveQuantity
  ?{title:"ROMANEIO ENCAMINHADO À ROTA",detail:"Quantidade registrada no checklist e liberada para entrega."}
  :{title:"CONFERÊNCIA SEM ENVIO",detail:"Checklist salvo sem quantidades expedidas. Nenhum romaneio foi encaminhado à rota."};
}
