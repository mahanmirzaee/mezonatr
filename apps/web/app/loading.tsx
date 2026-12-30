import BrandScreen from '@/components/BrandScreen';

// Shown while a route's content is on its way: the branded panel instead
// of a blank white page. It is only a visual fallback — it adds no data
// fetching and never delays real content.
export default function Loading() {
  return <BrandScreen loading />;
}
