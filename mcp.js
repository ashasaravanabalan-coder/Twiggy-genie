import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';
import * as c from './core.js';
const s=z.string(),n=z.number(),b=z.boolean(),int=z.number().int();
const dish=z.object({dish_id:s,name:s,restaurant_id:s,restaurant:s,price:n,veg_type:s,spice_level:n,allergens:z.array(s),rating:n,eta_minutes:n,quantity:n.optional()});
const items={items:z.array(dish),total:n},order={order_id:s,status:s,total:n};
const tools={
 search_restaurants:['Search safe dishes at open restaurants in your city',{query:s.optional(),cuisine:s.optional(),restaurant:s.optional(),veg_only:b.optional(),max_price:n.optional(),min_rating:n.optional(),max_eta_minutes:n.optional(),min_spice:n.optional(),max_spice:n.optional()},{results:z.array(dish)},(u,a)=>({results:c.search(u,a)})],
 get_menu:['Menu of one restaurant, filtered for your diet and allergens',{restaurant_id:s},{restaurant:s,open:b,dishes:z.array(dish)},(u,a)=>c.menu(u,a.restaurant_id)],
 add_to_cart:['Add quantity of a dish. replace=true sets the quantity; 0 removes',{dish_id:s,quantity:int.min(-50).max(50).optional(),replace:b.optional()},items,c.add],
 view_cart:['Show the cart',{},items,c.cart],
 preview_order:['Price the cart and get a confirmation id. Show this to the user and wait for yes',{max_total:n.optional()},{...items,confirmation_id:s,address:s,over_budget:b,needs_extra_confirmation:b,eta_minutes:n},c.preview],
 place_order:['Place the previewed order, only after the user says yes',{confirmation_id:s,confirm_high_value:b.optional()},order,c.place],
 track_order:['Order status',{order_id:s},order,c.track],
 cancel_order:['Cancel an order before preparation',{order_id:s},order,c.cancel]};
export function mcpServer(user){
 const server=new McpServer({name:'twiggy',version:'1.0.0'});
 for(const[name,[description,inputSchema,outputSchema,fn]]of Object.entries(tools))
  server.registerTool(name,{description,inputSchema,outputSchema},async args=>{
   try{const out=fn(user,args);return{content:[{type:'text',text:JSON.stringify(out)}],structuredContent:out}}
   catch(e){return{isError:true,content:[{type:'text',text:e.message}]}}});
 return server}
