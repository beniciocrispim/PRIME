export const safeCommunityStatus = status=>({
 preparing:['Preparando mídia','Aguardando preparação técnica. A mídia original continua privada.'],
 pending:['Em revisão','Ainda não houve aprovação confirmada pelo servidor. A cópia permanece fora da comunidade.'],
 approved:['Revisão aprovada','A cópia aprovada pode aparecer na comunidade enquanto estiver vigente.'],
 rejected:['Não aprovada','A mídia não será compartilhada.'],
 revoked:['Retirada','A mídia não será mais exibida na comunidade.'],
})[status]||['Privada','Nenhuma publicação confirmada.']
export const validCommunityAsset=(item,asset)=>item?.status==='ready'&&['post','short','story'].includes(item.kind)&&['image/jpeg','video/mp4','video/webm'].includes(asset?.mime)&&item?.assets?.length===1
export const reviewCommunityAccess=(hub,viewer,owner)=>!!viewer&&viewer!==owner&&hub?.loaded===true&&hub.permissions?.moderator===true&&hub.permissions?.social_ok===true
export function communityDecisionAllowed({hub,viewer,row,decision,inspected,attested,reason}){
 return reviewCommunityAccess(hub,viewer,row?.owner)&&row?.status==='pending'&&['approve','reject'].includes(decision)&&reason.trim().length>=4&&reason.trim().length<=220&&(decision==='reject'||(inspected===true&&attested===true))
}

export const canRequestAutomaticReview=(hub,asset)=>hub?.loaded===true&&hub.permissions?.social_ok===true&&asset?.mime==='image/jpeg'
