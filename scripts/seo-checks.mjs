import assert from 'node:assert/strict';
import {
  pageMeta, canonicalUrl, productStructuredData, serializeJsonLd,
  hasCatalogFilters,
} from '../app/lib/seo.js';

const location = {pathname: '/products/preservation-frame', search: '?size=8*8+Inch&Depth=Deep+Casted&utm_source=google'};
const image = {url: 'https://cdn.shopify.com/test.jpg'};
const product = {
  id: 'gid://shopify/Product/42',
  title: 'Varmala Preservation Frame',
  vendor: 'Resin Craft Home',
  description: 'Real handmade preservation frame',
  images: {nodes: [image]},
  seo: {title: 'Varmala Preservation | Resin Craft Home', description: 'Save wedding flowers in a handmade keepsake.'},
  options: [
    {name: 'size', optionValues: [{name: '8*8 Inch'}, {name: '12*12 Inch'}]},
    {name: 'Depth', optionValues: [{name: 'Deep Casted'}, {name: 'Coated'}]},
  ],
};
const variant = {
  id: 'gid://shopify/ProductVariant/123',
  title: '8*8 Inch / Deep Casted',
  sku: 'RCH-TEST-8',
  price: {amount: '2500.0', currencyCode: 'INR'},
  availableForSale: true,
  image,
  selectedOptions: [{name: 'size', value: '8*8 Inch'}, {name: 'Depth', value: 'Deep Casted'}],
};
const meta = pageMeta({location, title: product.title, seo: product.seo, description: product.description});
assert.equal(meta[0].title, 'Varmala Preservation | Resin Craft Home');
assert.equal(meta[1].content, product.seo.description);
assert.deepEqual(meta[2], {tagName: 'link', rel: 'canonical', href: 'https://resincrafthome.com/products/preservation-frame'});
assert.equal(canonicalUrl({pathname: '/collections/clocks/', search: '?utm_source=google&cursor=ABC%2B%2F&direction=previous'}, {paginated: true}), 'https://resincrafthome.com/collections/clocks?direction=previous&cursor=ABC%2B%2F');
assert.equal(canonicalUrl({pathname: '/', search: '?utm_source=google'}), 'https://resincrafthome.com/');
assert.equal(canonicalUrl({pathname: '/EN-IN/products/frame'}), 'https://resincrafthome.com/EN-IN/products/frame');
assert.equal(hasCatalogFilters('?sort=featured&utm_source=google'), false);
assert.equal(hasCatalogFilters('?color=Gold'), true);
assert.ok(pageMeta({location, title: 'Test', description: 'one '.repeat(100)})[1].content.length <= 160);
assert.equal(pageMeta({location, title: 'Test', description: '<p>Real &amp; custom</p>'})[1].content, 'Real & custom');

let schema = productStructuredData(product, variant, location)['@graph'][0];
assert.equal(schema['@type'], 'Product');
assert.equal(schema.offers.price, '2500.0');
assert.equal(schema.offers.priceCurrency, 'INR');
assert.equal(schema.offers.availability, 'https://schema.org/InStock');
assert.equal(schema.offers.url, 'https://resincrafthome.com/products/preservation-frame?size=8*8+Inch&Depth=Deep+Casted');
assert.equal(schema.size, '8*8 Inch');
assert.deepEqual(schema.additionalProperty, [{'@type': 'PropertyValue', name: 'Depth', value: 'Deep Casted'}]);
assert.equal(productStructuredData(product, {...variant, availableForSale: false}, location)['@graph'][0].offers.availability, 'https://schema.org/OutOfStock');
assert.equal(productStructuredData(product, {...variant, price: null}, location)['@graph'].length, 1);
const v1 = {...variant, selectedOptions: [{name: 'size', value: '8*8 Inch'}]};
const v2 = {...v1, sku: 'RCH-TEST-12', price: {amount: '3500', currencyCode: 'INR'}, selectedOptions: [{name: 'size', value: '12*12 Inch'}]};
const grouped = {...product, options: product.options.slice(0, 1), seoVariants: {nodes: [v1, v2], pageInfo: {hasNextPage: false}}};
schema = productStructuredData(grouped, v1, location)['@graph'][0];
assert.equal(schema['@type'], 'ProductGroup');
assert.deepEqual(schema.variesBy, ['https://schema.org/size']);
assert.equal(schema.hasVariant[1].offers.price, '3500');
assert.equal(productStructuredData({...grouped, seoVariants: {nodes: [v1, v2], pageInfo: {hasNextPage: true}}}, v1, location)['@graph'][0]['@type'], 'Product');
assert.equal(productStructuredData({...grouped, seoVariants: {nodes: [v1, {...v2, sku: ''}]}}, v1, location)['@graph'][0]['@type'], 'Product');
const unsafe = {name: '</script><script>alert(1)</script>'};
assert.ok(!serializeJsonLd(unsafe).includes('</script>'));
assert.deepEqual(JSON.parse(serializeJsonLd(unsafe)), unsafe);
process.stdout.write('SEO checks passed: canonical, metadata, pagination, variant URLs and offers, groups, script escaping.\n');
