export function reviewAccess(hub,viewer,owner){
  return Boolean(viewer&&hub?.loaded===true&&hub.permissions?.moderator===true&&hub.permissions?.social_ok===true&&viewer!==owner)
}
export function reviewStatus(row){
  if(!row)return {label:'Ainda privado',description:'Este vídeo não foi submetido à revisão.'}
  switch(row.status){
    case 'pending':return {label:'Em revisão',description:'Apenas você e a moderação autorizada podem consultar este vídeo enquanto aguarda uma decisão.'}
    case 'approved':return {label:'Aprovado',description:'A revisão foi aprovada pelo servidor. Apenas conexões adultas mútuas autorizadas podem acessar o vídeo original e a legenda.'}
    case 'rejected':return {label:'Não aprovado',description:'O vídeo continua privado. Confira o motivo informado.'}
    case 'revoked':return {label:'Compartilhamento retirado',description:'A revisão foi revogada. O vídeo permanece privado.'}
    default:return {label:'Estado indisponível',description:'Atualize para consultar o estado confirmado pelo servidor.'}
  }
}
export function canDecideVideo({hub,viewer,row,technical,watched,reason,decision}){
 return reviewAccess(hub,viewer,row?.owner)&&row?.status==='pending'&&typeof reason==='string'&&reason.trim().length>=4&&reason.trim().length<=220&&(['approve','reject'].includes(decision))&&(decision==='reject'||(technical===true&&watched===true))
}
