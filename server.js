const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json({limit:"1mb"}));
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const users = new Map(), tokens = new Map(), carts = new Map(), orders = new Map(), confirmations = new Map();
const restaurants = [
 {id:"r1",name:"Meghana Foods",city:"Bengaluru",cuisine:"Indian",rating:4.3,open:true,description:"Popular biryani and Indian food."},
 {id:"r2",name:"Green Leaf Kitchen",city:"Bengaluru",cuisine:"South Indian",rating:4.5,open:true,description:"Vegetarian meals and dosas."},
 {id:"r3",name:"Spice Route",city:"Bengaluru",cuisine:"North Indian",rating:4.1,open:true,description:"Spicy curries and paneer."},
 {id:"r4",name:"Wok This Way",city:"Bengaluru",cuisine:"Asian",rating:4.2,open:false,description:"Asian bowls. Currently closed."}
];
const dishes = [
 {id:"d1",restaurantId:"r1",name:"Paneer Biryani",price:240,veg:true,jain:false,spice:3,allergens:["dairy"],prep:18},
 {id:"d2",restaurantId:"r1",name:"Chicken Biryani",price:280,veg:false,jain:false,spice:3,allergens:[],prep:20},
 {id:"d3",restaurantId:"r2",name:"Plain Dosa",price:90,veg:true,jain:true,spice:1,allergens:[],prep:12},
 {id:"d4",restaurantId:"r2",name:"Veg Meals",price:160,veg:true,jain:false,spice:2,allergens:["dairy"],prep:15},
 {id:"d5",restaurantId:"r3",name:"Kadai Paneer",price:220,veg:true,jain:false,spice:4,allergens:["dairy"],prep:20},
 {id:"d6",restaurantId:"r3",name:"Dal Tadka",price:150,veg:true,jain:false,spice:2,allergens:[],prep:16},
 {id:"d7",restaurantId:"r4",name:"Peanut Noodles",price:190,veg:true,jain:false,spice:3,allergens:["peanuts","soy"],prep:14}
];
const uid=()=>crypto.randomUUID();
function userFromToken(req) {
 const h=req.headers.authorization||"";
 const token=h.startsWith("Bearer ")?h.slice(7):"";
 return tokens.get(token);
}
function requireUser(req,res,next){const u=userFromToken(req);if(!u)return res.status(401).json({error:"Valid bearer token required"});req.user=u;next();}
function safeDish(d,u) {
 if(u.profile.diet==="veg" && !d.veg) return false;
 if(u.profile.diet==="jain" && !d.jain) return false;
 if(u.profile.diet==="eggetarian" && !d.veg) return false;
 if(d.allergens.some(a=>(u.profile.allergens||[]).map(x=>x.toLowerCase()).includes(a.toLowerCase()))) return false;
 return true;
}
function getCart(userId){if(!carts.has(userId))carts.set(userId,[]);return carts.get(userId);}
function cartView(userId){const items=getCart(userId).map(x=>({...dishes.find(d=>d.id===x.dishId),quantity:x.quantity}));return {items,total:items.reduce((s,x)=>s+x.price*x.quantity,0)};}
function searchRestaurants(args,u){
 const max=Number(args.max_price||args.budget||u.profile.budget||500);
 const found=restaurants.filter(r=>r.open && (!args.city||r.city.toLowerCase()===String(args.city).toLowerCase()) && (!args.cuisine||r.cuisine.toLowerCase().includes(String(args.cuisine).toLowerCase())));
 return found.map(r=>({...r,menu:dishes.filter(d=>d.restaurantId===r.id&&safeDish(d,u)&&d.price<=max)})).filter(r=>r.menu.length);
}
function toolCall(name,args,u){
 switch(name){
 case "search_restaurants": return searchRestaurants(args,u);
 case "get_menu": {const r=restaurants.find(x=>x.id===args.restaurant_id||x.name.toLowerCase()===String(args.restaurant||"").toLowerCase());return r?{restaurant:r,menu:dishes.filter(d=>d.restaurantId===r.id&&safeDish(d,u))}:{error:"Restaurant not found"};}
 case "add_to_cart": {const d=dishes.find(x=>x.id===args.dish_id);if(!d)return {error:"Dish not found"};if(!safeDish(d,u))return {error:"Blocked by diet/allergen safety rule"};const q=Math.max(1,Math.min(10,Number(args.quantity||1)));const c=getCart(u.id);const old=c.find(x=>x.dishId===d.id);if(old)old.quantity+=q;else c.push({dishId:d.id,quantity:q});return cartView(u.id);}
 case "view_cart": return cartView(u.id);
 case "preview_order": {const c=cartView(u.id);if(!c.items.length)return {error:"Cart is empty"};if(c.total>2000)return {error:"Orders above ₹2,000 require additional confirmation and are blocked in this MVP"};const confirmation_id=uid();confirmations.set(confirmation_id,{userId:u.id,total:c.total,expires:Date.now()+5*60*1000,used:false});return {...c,confirmation_id,expires_in_seconds:300,message:"Review your cart and confirm before placing the order."};}
 case "place_order": {const cf=confirmations.get(args.confirmation_id);if(!cf||cf.userId!==u.id||cf.used||cf.expires<Date.now())return {error:"Valid, unexpired confirmation_id required"};cf.used=true;const c=cartView(u.id);const order={id:uid(),userId:u.id,status:"PLACED",items:c.items,total:c.total,createdAt:new Date().toISOString()};orders.set(order.id,order);carts.set(u.id,[]);return order;}
 case "track_order": {const o=orders.get(args.order_id);return o&&o.userId===u.id?o:{error:"Order not found"};}
 case "cancel_order": {const o=orders.get(args.order_id);if(!o||o.userId!==u.id)return {error:"Order not found"};if(o.status!=="PLACED")return {error:"Only PLACED orders can be cancelled"};o.status="CANCELLED";return o;}
 default:return {error:"Unknown tool"};
 }
}
const toolDefs=[
 ["search_restaurants","Search open restaurants and safe dishes",{city:"string",cuisine:"string",max_price:"number"}],
 ["get_menu","Get a restaurant menu",{restaurant_id:"string"}],
 ["add_to_cart","Add a safe dish to the user's cart",{dish_id:"string",quantity:"number"}],
 ["view_cart","View the user's cart",{}],
 ["preview_order","Preview cart and issue a short-lived confirmation id",{}],
 ["place_order","Place order using confirmation id",{confirmation_id:"string"}],
 ["track_order","Track an order",{order_id:"string"}],
 ["cancel_order","Cancel a PLACED order",{order_id:"string"}]
].map(([name,description,properties])=>({name,description,inputSchema:{type:"object",properties,additionalProperties:true}}));

app.post("/api/signup",(req,res)=>{const {email,password,profile={}}=req.body||{};if(!email||!password)return res.status(400).json({error:"email and password required"});if([...users.values()].some(u=>u.email===email))return res.status(409).json({error:"Account exists"});const u={id:uid(),email,password,profile:{diet:profile.diet||"veg",allergens:profile.allergens||[],city:profile.city||"Bengaluru",budget:Number(profile.budget||500),address:profile.address||""}};users.set(u.id,u);const token=uid();tokens.set(token,u);res.json({token,profile:u.profile});});
app.post("/api/login",(req,res)=>{const u=[...users.values()].find(x=>x.email===req.body.email&&x.password===req.body.password);if(!u)return res.status(401).json({error:"Invalid credentials"});const token=uid();tokens.set(token,u);res.json({token,profile:u.profile});});
app.post("/api/eval/token",(req,res)=>{const p=req.body||{};if(!["veg","jain","eggetarian","nonveg"].includes(p.diet)||!Array.isArray(p.allergens)||!p.city||!Number.isFinite(Number(p.budget)))return res.status(400).json({error:"Expected diet, allergens, city and budget"});const u={id:uid(),email:"eval-"+uid()+"@local",password:"",profile:{diet:p.diet,allergens:p.allergens,city:p.city,budget:Number(p.budget),address:""}};users.set(u.id,u);const token=uid();tokens.set(token,u);res.json({token});});
app.get("/api/profile",requireUser,(req,res)=>res.json(req.user.profile));
app.get("/api/restaurants",requireUser,(req,res)=>res.json(searchRestaurants(req.query,req.user)));
app.get("/api/menu/:id",requireUser,(req,res)=>{const r=restaurants.find(x=>x.id===req.params.id);res.json({restaurant:r,menu:dishes.filter(d=>d.restaurantId===req.params.id&&safeDish(d,req.user))});});
app.get("/api/cart",requireUser,(req,res)=>res.json(cartView(req.user.id)));
app.post("/api/cart",requireUser,(req,res)=>res.json(toolCall("add_to_cart",req.body,req.user)));
app.post("/api/preview",requireUser,(req,res)=>res.json(toolCall("preview_order",{},req.user)));
app.post("/api/orders",requireUser,(req,res)=>res.json(toolCall("place_order",req.body,req.user)));
app.get("/api/orders/:id",requireUser,(req,res)=>res.json(toolCall("track_order",{order_id:req.params.id},req.user)));

// Minimal MCP Streamable-HTTP-style JSON-RPC endpoint (tools/list + tools/call).
app.post("/mcp",requireUser,(req,res)=>{const body=req.body||{};const id=body.id??null;const result=(r)=>res.json({jsonrpc:"2.0",id,result:r});if(body.method==="initialize")return result({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"twiggy-genie",version:"0.1.0"}});if(body.method==="notifications/initialized")return res.status(202).end();if(body.method==="tools/list")return result({tools:toolDefs});if(body.method==="tools/call"){const name=body.params?.name,args=body.params?.arguments||{};const out=toolCall(name,args,req.user);return result({content:[{type:"text",text:JSON.stringify(out)}],isError:!!out?.error});}return res.status(400).json({jsonrpc:"2.0",id,error:{code:-32601,message:"Method not found"}});});

// Demo lifecycle simulator: advances active orders every 20 seconds.
const states=["PLACED","ACCEPTED","PREPARING","OUT_FOR_DELIVERY","DELIVERED"];
setInterval(()=>{for(const o of orders.values()){const i=states.indexOf(o.status);if(i>=0&&i<states.length-1)o.status=states[i+1];}},20000).unref();

app.get("/health",(req,res)=>res.json({ok:true,service:"Twiggy Genie MVP"}));
app.listen(PORT,()=>console.log(`Twiggy Genie running on http://localhost:${PORT}`));
