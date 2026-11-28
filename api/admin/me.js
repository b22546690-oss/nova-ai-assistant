import {cors,getUser,getAdmin} from "../_lib/server.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({error:"Method not allowed."});
  const user = await getUser(req);
  if (!user) return res.status(401).json({error:"Sign in required."});
  return res.status(200).json({isAdmin:await getAdmin(req)});
}
