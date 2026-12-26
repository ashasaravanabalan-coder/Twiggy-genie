import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes,scryptSync,createHash,timingSafeEqual} from 'node:crypto';
const load=f=>JSON.parse(readFileSync(new URL(`data/${f}.json`,import.meta.url)));
export const R=new Map(load('restaurants').map(r=>[r.id,r])), D=new Map(load('dishes').map(d=>[d.id,d]));
const db=new DatabaseSync(process.env.DB||'twiggy.db');
db.exec(`create table if not exists users(id integer primary key,email text unique,pass text,token text,profile text);
create table if not exists carts(user int,dish text,qty int,primary key(user,dish));
create table if not exists previews(id text primary key,user int,snap text,expires int,used int default 0);
create table if not exists orders(id text primary key,user int,data text,created int,cancelled int default 0)`);
const q=(s,...a)=>db.prepare(s).all(...a), run=(s,...a)=>db.prepare(s).run(...a);
const rid=()=>randomBytes(16).toString('hex'), sha=s=>createHash('sha256').update(s).digest('hex');
export const fail=m=>{throw new Error(m)};

const ALG=['dairy','gluten','soy','peanut','tree_nut','egg','shellfish'];
const SYN={milk:'dairy',lactose:'dairy',wheat:'gluten',soya:'soy',prawn:'shellfish',seafood:'shellfish',groundnut:'peanut',treenut:'tree_nut',cashew:'tree_nut',almond:'tree_nut'};
export const allergens=list=>[...new Set((list||[]).flatMap(x=>{let a=String(x).toLowerCase().trim().replace(/[ -]/g,'_').replace(/s$/,'');
 if(a==='nut')return['peanut','tree_nut'];a=SYN[a]||a;return ALG.includes(a)?[a]:fail(`Unsupported allergen: ${x}`)}))];
function profile(p={}){
 const diet=p.diet||'veg';['veg','jain','eggetarian','nonveg'].includes(diet)||fail('Bad diet');
 const near=[...R.values()].filter(r=>r.city===p.city);near.length||fail('Unknown city');
 const avg=k=>near.reduce((s,r)=>s+r[k],0)/near.length;
 return{diet,allergens:allergens(p.allergens),city:p.city,budget:Number(p.budget)||500,address:p.address||`${p.city} city centre`,lat:p.lat??avg('lat'),lng:p.lng??avg('lng')}}
const issue=id=>{const t=rid();run('update users set token=? where id=?',sha(t),id);return t};
const hash=(pw,salt=rid())=>salt+':'+scryptSync(pw,salt,32).toString('hex');
export function signup({email,password,...p}){
 (email&&password?.length>=8)||fail('Email and password (8+ characters) required');
 const r=run('insert into users(email,pass,profile) values(?,?,?)',email,hash(password),JSON.stringify(profile(p)));return issue(r.lastInsertRowid)}
export function login({email,password=''}){
 const u=q('select * from users where email=?',email||'')[0];
 (u?.pass&&timingSafeEqual(Buffer.from(u.pass),Buffer.from(hash(password,u.pass.split(':')[0]))))||fail('Wrong email or password');return issue(u.id)}
export const evalUser=p=>issue(run('insert into users(profile) values(?)',JSON.stringify(profile(p))).lastInsertRowid);
export function auth(t){const u=t&&q('select * from users where token=?',sha(t))[0];return u?{id:u.id,...JSON.parse(u.profile)}:null}
export function addAllergens(u,list){u.allergens=allergens([...u.allergens,...list]);const{id,...p}=u;run('update users set profile=? where id=?',JSON.stringify(p),id)}

const dietOk=(diet,d)=>diet==='nonveg'||(diet==='eggetarian'?d.veg_type!=='nonveg':d.veg_type==='veg'&&(diet!=='jain'||d.jain_friendly));
const safe=(u,d)=>dietOk(u.diet,d)&&!d.allergens.some(a=>u.allergens.includes(a));
export function isOpen(r,now=new Date()){
 if(!r.is_open)return false;if(process.env.IGNORE_HOURS)return true;
 const t=now.toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour12:false}).slice(0,5),[a,b]=r.open_hours.split('-');
 return a<b?t>=a&&t<b:t>=a||t<b}
const km=(a,b)=>111*Math.hypot(a.lat-b.lat,(a.lng-b.lng)*Math.cos(a.lat*Math.PI/180));
const eta=(u,d)=>Math.ceil(d.prep_minutes+km(u,R.get(d.restaurant_id))*2.4); // 25 km/h
const view=(u,d)=>({dish_id:d.id,name:d.name,restaurant_id:d.restaurant_id,restaurant:R.get(d.restaurant_id).name,price:d.price,veg_type:d.veg_type,spice_level:d.spice_level,allergens:d.allergens,rating:d.rating,eta_minutes:eta(u,d)});
export function search(u,f){
 const has=(s,x)=>!x||s.toLowerCase().includes(x.toLowerCase());
 return[...D.values()].filter(d=>{const r=R.get(d.restaurant_id);
  return r.city===u.city&&isOpen(r)&&safe(u,d)&&has(d.name,f.query)&&has(r.cuisine,f.cuisine)&&has(r.name,f.restaurant)
  &&(!f.veg_only||d.veg_type==='veg')&&d.price<=(f.max_price??1e9)&&d.rating>=(f.min_rating??0)&&eta(u,d)<=(f.max_eta_minutes??1e9)
  &&d.spice_level>=(f.min_spice??0)&&d.spice_level<=(f.max_spice??5)})
 .sort((a,b)=>b.rating-a.rating||a.price-b.price).slice(0,8).map(d=>view(u,d))}
export function menu(u,id){const r=R.get(id);(r&&r.city===u.city)||fail('No such restaurant in your city');
 return{restaurant:r.name,open:isOpen(r),dishes:[...D.values()].filter(d=>d.restaurant_id===id&&safe(u,d)).map(d=>view(u,d))}}
function check(u,d){const r=R.get(d.restaurant_id);
 r.city===u.city||fail('Restaurant does not deliver to your city');isOpen(r)||fail('Restaurant is closed');
 safe(u,d)||fail(`Blocked: ${d.name} conflicts with your diet or allergens`)}
export function cart(u){const items=q('select * from carts where user=?',u.id).map(c=>({...view(u,D.get(c.dish)),quantity:c.qty}));
 return{items,total:items.reduce((s,i)=>s+i.price*i.quantity,0)}}
export function add(u,{dish_id,quantity=1,replace=false}){
 const d=D.get(dish_id)||fail('No such dish'),old=q('select qty from carts where user=? and dish=?',u.id,dish_id)[0]?.qty||0,n=replace?quantity:old+quantity;
 if(n<=0)run('delete from carts where user=? and dish=?',u.id,dish_id);
 else{check(u,d);n<=50||fail('Maximum 50 of one dish');
  cart(u).items.some(i=>i.restaurant_id!==d.restaurant_id)&&fail('Cart has another restaurant. Remove those items first.');
  run('insert or replace into carts values(?,?,?)',u.id,dish_id,n)}
 return cart(u)}
const snap=(u,c)=>JSON.stringify([c.items.map(i=>[i.dish_id,i.quantity,i.price]),u.address,u.diet,u.allergens]);
export function preview(u,{max_total}={}){
 const c=cart(u);c.items.length||fail('Cart is empty');c.items.forEach(i=>check(u,D.get(i.dish_id)));
 max_total&&c.total>max_total&&fail(`Total ₹${c.total} exceeds the limit of ₹${max_total}`);
 const id=rid();run('insert into previews(id,user,snap,expires) values(?,?,?,?)',id,u.id,snap(u,c),Date.now()+3e5);
 return{confirmation_id:id,...c,address:u.address,over_budget:c.total>u.budget,needs_extra_confirmation:c.total>2000,eta_minutes:Math.max(...c.items.map(i=>i.eta_minutes))}}
export function place(u,{confirmation_id,confirm_high_value}){
 const p=q('select * from previews where id=? and user=?',confirmation_id,u.id)[0];
 (p&&!p.used&&p.expires>Date.now())||fail('Invalid or expired confirmation id. Call preview_order again.');
 const c=cart(u);snap(u,c)===p.snap||fail('Cart or profile changed. Call preview_order again.');
 c.items.forEach(i=>check(u,D.get(i.dish_id)));
 c.total>2000&&!confirm_high_value&&fail('Order is above ₹2,000. Ask the user again, then set confirm_high_value.');
 const id='O'+rid().slice(0,10);
 run('update previews set used=1 where id=?',p.id);run('insert into orders(id,user,data,created) values(?,?,?,?)',id,u.id,JSON.stringify(c),Date.now());run('delete from carts where user=?',u.id);
 return track(u,{order_id:id})}
const STAGES=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
export function track(u,{order_id}){const o=q('select * from orders where id=? and user=?',order_id,u.id)[0]||fail('No such order');
 const step=(process.env.STEP_SECONDS||60)*1000;
 return{order_id,status:o.cancelled?'CANCELLED':STAGES[Math.min(4,Math.floor((Date.now()-o.created)/step))],total:JSON.parse(o.data).total}}
export function cancel(u,a){['PLACED','ACCEPTED'].includes(track(u,a).status)||fail('Too late to cancel');run('update orders set cancelled=1 where id=?',a.order_id);return track(u,a)}
