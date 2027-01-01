// The verified, customer-facing Hydrogen domain, not the internal Shopify domain.
export const SITE_ORIGIN = 'https://resincrafthome.com';
export const SITE_NAME = 'Resin Craft Home';
export const SITE_DESCRIPTION =
  'Discover handmade resin gifts, wedding flower and varmala preservation, and personalized keepsakes from Resin Craft Home.';

export function plainText(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateDescription(value) {
  const text = plainText(value);
  if (text.length <= 160) return text;
  const cut = text.slice(0, 157).trimEnd();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut) + '…';
}

export function brandedTitle(value) {
  const title = plainText(value) || SITE_NAME;
  if (title.toLowerCase().includes(SITE_NAME.toLowerCase())) return title;
  return `${title} | ${SITE_NAME}`;
}

/**
 * Canonicalize tracking/option/filter duplicates, but give genuine cursor
 * pagination a separate canonical so Google can discover later result pages.
 */
export function canonicalUrl(location = {}, {paginated = false, path} = {}) {
  const pathname = path ?? location.pathname ?? '/';
  const url = new URL(SITE_ORIGIN);
  url.pathname = pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  url.search = '';
  if (paginated) {
    const query = new URLSearchParams(location.search || '');
    const cursor = query.get('cursor');
    if (cursor) {
      url.searchParams.set('direction', query.get('direction') === 'previous' ? 'previous' : 'next');
      url.searchParams.set('cursor', cursor);
    }
  }
  return url.toString();
}

export function pageMeta({
  location,
  seo,
  title,
  description,
  fallbackDescription = SITE_DESCRIPTION,
  image,
  paginated = false,
  path,
  noindex = false,
}) {
  const finalTitle = brandedTitle(plainText(seo?.title) || title);
  const finalDescription = truncateDescription(
    plainText(seo?.description) || plainText(description) || fallbackDescription,
  );
  const url = canonicalUrl(location, {paginated, path});
  return [
    {title: finalTitle},
    {name: 'description', content: finalDescription},
    {tagName: 'link', rel: 'canonical', href: url},
    {property: 'og:site_name', content: SITE_NAME},
    {property: 'og:title', content: finalTitle},
    {property: 'og:description', content: finalDescription},
    {property: 'og:url', content: url},
    ...(image?.url
      ? [
          {property: 'og:image', content: image.url},
          ...(image.altText ? [{property: 'og:image:alt', content: image.altText}] : []),
        ]
      : []),
    ...(noindex ? [{name: 'robots', content: 'noindex,follow'}] : []),
  ];
}

export function hasCatalogFilters(search = '') {
  const query = new URLSearchParams(search);
  return ['type', 'color', 'availability', 'minPrice', 'maxPrice', 'sort']
    .some((key) => query.has(key) && !['', 'all', 'featured'].includes(query.get(key)));
}

// Use the actual Hydrogen selected-option names and values, not variant IDs:
// these are the same addressable option URLs used by ProductForm.
export function variantUrl(productUrl, variant) {
  const url = new URL(productUrl);
  for (const option of variant?.selectedOptions ?? []) {
    if (option.name === 'Title' && option.value === 'Default Title') continue;
    url.searchParams.set(option.name, option.value);
  }
  return url.toString();
}

const SCHEMA_BASE = 'https://schema.org/';
const OPTION_PROPERTIES = {
  color: 'color',
  colour: 'color',
  size: 'size',
  material: 'material',
  pattern: 'pattern',
};

function productOptions(variant) {
  const fields = {};
  const extra = [];
  for (const option of variant.selectedOptions ?? []) {
    if (!option.value || (option.name === 'Title' && option.value === 'Default Title')) continue;
    const key = OPTION_PROPERTIES[option.name.toLowerCase().trim()];
    if (key) fields[key] = option.value;
    else extra.push({'@type': 'PropertyValue', name: option.name, value: option.value});
  }
  return {...fields, ...(extra.length ? {additionalProperty: extra} : {})};
}

function variantProduct(product, variant, productUrl) {
  if (!variant?.price || variant.price.amount == null || !variant.price.currencyCode) return null;
  const price = Number(variant.price.amount);
  if (!Number.isFinite(price) || price < 0) return null;
  const url = variantUrl(productUrl, variant);
  const description = plainText(product.description);
  const image = variant.image?.url || product.images?.nodes?.[0]?.url;
  return {
    '@type': 'Product',
    '@id': `${url}#product`,
    name: variant.title && variant.title !== 'Default Title'
      ? `${product.title} – ${variant.title}`
      : product.title,
    url,
    ...(description ? {description} : {}),
    ...(image ? {image: [image]} : {}),
    ...(product.vendor ? {brand: {'@type': 'Brand', name: product.vendor}} : {}),
    ...(variant.sku?.trim() ? {sku: variant.sku.trim()} : {}),
    ...productOptions(variant),
    offers: {
      '@type': 'Offer',
      url,
      price: variant.price.amount,
      priceCurrency: variant.price.currencyCode,
      availability: SCHEMA_BASE + (variant.availableForSale ? 'InStock' : 'OutOfStock'),
    },
  };
}

export function breadcrumbData(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(({name, url}, index) => ({
      '@type': 'ListItem', position: index + 1, name, item: url,
    })),
  };
}

export function productStructuredData(product, selectedVariant, location) {
  if (!product?.title) return null;
  const productUrl = canonicalUrl(location);
  const selected = variantProduct(product, selectedVariant, productUrl);
  const breadcrumbs = breadcrumbData([
    {name: 'Home', url: SITE_ORIGIN + '/'},
    {name: 'Shop', url: SITE_ORIGIN + '/collections/all'},
    {name: product.title, url: productUrl},
  ]);

  const variants = product.seoVariants?.nodes ?? [];
  const names = (product.options ?? [])
    .filter((option) => (option.optionValues?.length ?? 0) > 1)
    .map((option) => OPTION_PROPERTIES[option.name.toLowerCase().trim()]);
  const skus = variants.map((variant) => variant.sku?.trim());
  // Google's ProductGroup supports these standardized variant properties and
  // unique SKUs/GTINs. For custom axes (e.g. casting depth), incomplete variant
  // lists or absent SKUs, use accurate selected-variant Product markup instead.
  const groupedProducts = variants.map((variant) => variantProduct(product, variant, productUrl));
  const canGroup = !product.seoVariants?.pageInfo?.hasNextPage
    && variants.length > 1
    && names.length > 0
    && names.every(Boolean)
    && skus.every(Boolean)
    && new Set(skus).size === variants.length
    && groupedProducts.every((variant) => variant && variant.image?.length);

  const entity = canGroup
    ? {
        '@type': 'ProductGroup',
        '@id': `${productUrl}#product-group`,
        productGroupID: product.id.split('/').pop(),
        name: product.title,
        url: productUrl,
        ...(plainText(product.description) ? {description: plainText(product.description)} : {}),
        ...(product.vendor ? {brand: {'@type': 'Brand', name: product.vendor}} : {}),
        variesBy: [...new Set(names)].map((name) => SCHEMA_BASE + name),
        hasVariant: groupedProducts,
      }
    : selected;
  return {
    '@context': SCHEMA_BASE,
    '@graph': [...(entity ? [entity] : []), breadcrumbs],
  };
}

// JSON inside a script tag must not allow product/page text to close the tag.
export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
