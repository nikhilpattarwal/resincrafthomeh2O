import {useNonce} from '@shopify/hydrogen';
import {serializeJsonLd} from '~/lib/seo';

export function SeoJsonLd({data}) {
  const nonce = useNonce();
  if (!data) return null;
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{__html: serializeJsonLd(data)}}
    />
  );
}
