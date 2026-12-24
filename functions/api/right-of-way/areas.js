import { handle } from "./areas.mjs";

export const onRequestGet = (context) => handle(context.request, context.env);
export const onRequestPost = (context) => handle(context.request, context.env);
