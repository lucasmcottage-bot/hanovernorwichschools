import {authClient} from './auth';

export function validAvatar(value:unknown):string|null{
 return typeof value==='string'&&value.length<=180000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null;
}
export async function prepareAvatar(file:File):Promise<string>{
 if(!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(file.type)||file.size>10*1024*1024)throw Error('Choose a JPG, PNG, WebP, GIF or AVIF image under 10 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image.');
  const size=Math.min(img.naturalWidth,img.naturalHeight);
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable.');
  ctx.fillStyle='#242424';ctx.fillRect(0,0,192,192);
  ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,192,192);
  const result=validAvatar(canvas.toDataURL('image/jpeg',.8));if(!result)throw Error('Could not prepare this image.');return result;
 }finally{URL.revokeObjectURL(url);}
}
export async function loadProfileAvatar(email:string):Promise<string|null>{
 if(!authClient)return null;
 const {data,error}=await authClient.auth.getUser();
 if(error||data.user?.email?.toLowerCase()!==email.toLowerCase())return null;
 return validAvatar(data.user.user_metadata?.nexus_avatar);
}
export async function saveProfileAvatar(email:string,avatar:string|null):Promise<void>{
 if(!authClient)throw Error('Sign in to update your profile.');
 const {data,error}=await authClient.auth.getUser();
 if(error||data.user?.email?.toLowerCase()!==email.toLowerCase())throw Error('Your account changed. Try again.');
 if(avatar&&!validAvatar(avatar))throw Error('Invalid profile picture.');
 const updated=await authClient.auth.updateUser({data:{nexus_avatar:avatar}});
 if(updated.error)throw Error('Could not save your profile picture. Try again.');
}
