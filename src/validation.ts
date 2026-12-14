import {z} from 'zod'
const id=z.string().regex(/^[A-Za-z0-9-]{1,60}$/).refine(v=>!(v in Object.prototype))
const day=z.string().date()
const name=z.string().trim().min(1).max(100)
const store=z.object({id,name,active:z.boolean(),webDaily:z.boolean().optional(),card:z.boolean().optional(),flyer:z.string().url().startsWith('https://').optional()})
const product=z.object({alternativeFor:z.string().max(40).optional(),url:z.string().url().max(512).regex(/^https:\/\/(?:www\.dm\.si\/p\/d\/|online\.spar\.si\/p\/)/),title:z.string().min(1).max(260)})
const food=z.object({web:z.record(z.enum(['dm','spar']),product).optional(),id,name,unit:name,icon:z.number().int().min(0).max(15),hidden:z.boolean().optional(),sample:z.boolean().optional(),dairy:z.enum(['prefer','only','any']).optional(),accepted:z.array(id).optional()})
const offer=z.object({title:z.string().max(260),key:id,target:id,free:z.boolean(),review:z.boolean(),card:z.string().max(40).optional(),
  link:z.string().url().regex(/^https:\/\/(?:www\.lidl|(?:www|letaki)\.hofer|(?:online|www)\.spar|www\.tus|www\.dm)\.si\//)})
const price=z.object({pack:name.optional(),id,food:id,store:id,cents:z.number().int().positive().max(9999999),date:day,at:z.string().datetime(),until:day.optional(),
  source:z.enum(['Ročno','Račun','Etiketa','Primer','Letak','Splet']),promo:z.boolean().optional(),regular:z.number().int().positive().optional(),offer:offer.optional()}).refine(p=>!p.until||p.until>=p.date)
const checks=z.array(z.object({store:id,at:z.string().datetime(),signature:id,ids:z.array(id),partial:z.boolean(),suggestions:z.array(price).optional()})).optional()
const qty=z.number().positive().max(9999)
const line=z.object({qty,done:z.boolean(),paid:price.optional()})
const basket=z.object({id,date:day,lines:z.array(z.object({food:id,name,unit:name,qty,price:price.optional()}))})
const strategy=z.object({threshold:z.number().int().min(0).max(9999999),limit:z.number().int().positive().max(1000).optional(),store:id.optional()}).optional()
export const backup=z.object({strategy,foods:z.array(food),stores:z.array(store).min(1),prices:z.array(price),list:z.record(id,line),baskets:z.array(basket),demo:z.boolean(),checks}).refine(d=>{
  const foods=new Set(d.foods.map(f=>f.id))
  const stores=new Set(d.stores.map(s=>s.id))
  return foods.size===d.foods.length && stores.size===d.stores.length && d.stores.some(s=>s.active) &&
    Object.keys(d.list).every(id=>foods.has(id)) && d.prices.every(p=>foods.has(p.food)&&stores.has(p.store))
})
export const eventSchema=z.object({strategy,
  id,foods:z.array(food).optional(),stores:z.array(store).optional(),prices:z.array(price).optional(),
  lines:z.array(z.object({food:id,line:line.nullable()})).optional(),basket:basket.optional(),
  checks,clearDemo:z.boolean().optional(),replace:backup.optional()
})
