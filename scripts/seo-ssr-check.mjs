import assert from 'node:assert/strict';

// Exercise the compiled Hydrogen worker with deterministic Storefront API data.
// Every fetch is mocked: this never reads or writes the production shop.
const shop = {id:'gid://shopify/Shop/1', name:'Resin Craft Home',
  primaryDomain:{url:'https://resincrafthome.com'}, brand:null, description:''};
const money = {amount:'2500.0', currencyCode:'INR'};
const picture = {__typename:'Image', id:'gid://shopify/Image/2', url:'https://cdn.shopify.com/test.jpg', altText:'Preservation frame', width:600, height:600};
const handle = 'preservation-frame';
const title = 'Wedding Flower Preservation Frame';
const variant = {id:'gid://shopify/ProductVariant/3', title:'8*8 Inch / Deep Casted',
  price: money, compareAtPrice:null, sku:'RCH-TEST-8', availableForSale:true,
  image:picture, product:{title, handle}, unitPrice:null,
  selectedOptions:[{name:'size',value:'8*8 Inch'},{name:'Depth',value:'Deep Casted'}]};
const product = {id:'gid://shopify/Product/4',handle,title,vendor:'Resin Craft Home',
  description:'Resin flower frame', descriptionHtml:'<p>Resin flower frame</p>',
  images:{nodes:[picture]}, encodedVariantExistence:'v1_0:0,', encodedVariantAvailability:'v1_0:0,',
  options:[{name:'size',optionValues:[{name:'8*8 Inch',firstSelectableVariant:variant,swatch:null}]},
           {name:'Depth',optionValues:[{name:'Deep Casted',firstSelectableVariant:variant,swatch:null}]}],
  selectedOrFirstAvailableVariant:variant, adjacentVariants:[],
  seo:{title:'Varmala Preservation | Resin Craft Home',description:'Wedding flower memories in resin.'},
  seoVariants:{nodes:[variant],pageInfo:{hasNextPage:false}}};
const connection = {nodes:[],pageInfo:{startCursor:null,endCursor:null,hasNextPage:false,hasPreviousPage:false}};
const fixtures = {
  Header:{shop, menu:{id:'gid://shopify/Menu/1',items:[]}},
  Footer:{menu:{id:'gid://shopify/Menu/2',items:[]}},
  ShopData:{shop:{id:shop.id}, localization:{country:{currency:{isoCode:'INR'}},language:{isoCode:'EN'}}},
  Product:{product},
  ProductRecommendations:{productRecommendations:[]},
  Collection:{collection:{id:'gid://shopify/Collection/1',handle:'clocks',title:'Clocks',description:'Handmade clocks',seo:{title:'Resin Clocks',description:'Shop artisan resin clocks.'},image:picture,products:connection}},
  Page:{page:{id:'gid://shopify/Page/1',handle:'contact-us',title:'Contact Us',seo:{title:null,description:null},body:'<p>Contact our craft shop.</p>'}},
  Blog:{blog:{handle:'news',title:'News',seo:{title:null,description:null},articles:connection}},
  RecommendedProducts:{products:connection},
  HeroProducts:{products:connection},
};
globalThis.caches = {open:async()=>({match:async()=>undefined,put:async()=>{},delete:async()=>true})};
globalThis.fetch = async (input, init) => {
  const r = new Request(input, init);
  if (!r.url.includes('/graphql.json')) throw new Error('Unexpected network request in test: ' + new URL(r.url).pathname);
  const {query, operationName} = await r.json();
  const name = operationName || query.match(/\b(?:query|mutation)\s+(\w+)/)?.[1];
  if (!(name in fixtures)) throw new Error('Missing mock for ' + name);
  return new Response(JSON.stringify({data:fixtures[name]}),{headers:{'Content-Type':'application/json'}});
};
const {default: worker} = await import('../dist/server/index.js');
const env = {
 SESSION_SECRET:'fixture-only-local-0123456789', PUBLIC_STORE_DOMAIN:'test.myshopify.com',
 PUBLIC_STOREFRONT_API_TOKEN:'fixture-only', PUBLIC_STOREFRONT_ID:'0',
 PUBLIC_CHECKOUT_DOMAIN:'test.myshopify.com', PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID:'fixture-only',
 PUBLIC_CUSTOMER_ACCOUNT_API_URL:'https://shopify.com/1',
};
async function html(path) {
 const response=await worker.fetch(new Request('https://resincrafthome.com'+path,{headers:{'User-Agent':'Googlebot'}}),env,{waitUntil:()=>{}});
 const body=await response.text();
 assert.equal(response.status,200,path+' returned '+response.status+' '+body.slice(0,160));
 return body;
}
function canonical(body,url){
 const matches=body.match(/<link[^>]+rel="canonical"[^>]*>/g)||[];
 assert.equal(matches.length,1,JSON.stringify(matches));
 assert.ok(matches[0].includes('href="'+url+'"'),matches[0]);
}
let body = await html('/products/preservation-frame?size=8*8+Inch&Depth=Deep+Casted&utm_source=google');
canonical(body,'https://resincrafthome.com/products/preservation-frame');
assert.match(body,/<title>Varmala Preservation \| Resin Craft Home<\/title>/);
assert.match(body,/name="description" content="Wedding flower memories in resin\."/);
const scripts = [...body.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map((m)=>JSON.parse(m[1]));
const data=scripts.flatMap((script)=>script['@graph']||[]).find((entity)=>entity['@type']==='Product');
assert.equal(data.offers.price,'2500.0');
assert.equal(data.offers.priceCurrency,'INR');
assert.equal(data.offers.url,'https://resincrafthome.com/products/preservation-frame?size=8*8+Inch&Depth=Deep+Casted');
assert.ok(body.includes('Available to order'));
body=await html('/collections/clocks');
canonical(body,'https://resincrafthome.com/collections/clocks');
assert.match(body,/<title>Resin Clocks \| Resin Craft Home<\/title>/);
body=await html('/pages/contact-us');
canonical(body,'https://resincrafthome.com/pages/contact-us');
assert.match(body,/<title>Contact Us \| Resin Craft Home<\/title>/);
body=await html('/blogs/news');
canonical(body,'https://resincrafthome.com/blogs/news');
assert.match(body,/<title>News &amp; Resin Craft Stories \| Resin Craft Home<\/title>/);
body=await html('/');
canonical(body,'https://resincrafthome.com/');
assert.match(body,/<title>Handmade Resin Gifts &amp; Varmala Preservation \| Resin Craft Home<\/title>/);
const organization=[...body.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
  .map((m)=>JSON.parse(m[1])).flatMap((script)=>script['@graph']||[])
  .find((entity)=>entity['@type']==='Organization');
assert.equal(organization.url,'https://resincrafthome.com/');
process.stdout.write('Compiled SSR checks passed: homepage, product canonical and exact offer schema, collection, page, and blog tags.\n');
