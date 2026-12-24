import type {Response} from 'express'
export class Failure extends Error{constructor(public status:number,message:string,public code='REQUEST_FAILED'){super(message)}}
export function check(value:unknown,status=409,message='That changed. Refresh and try again.',code?:string):asserts value {if(!value)throw new Failure(status,message,code)}
export function ok(res:Response,data:unknown=null,status=200){res.status(status).json({success:true,data})}
