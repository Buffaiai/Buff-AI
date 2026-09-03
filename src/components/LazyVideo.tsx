import { useRef } from 'react';
import { useInView } from 'framer-motion';

type LazyVideoProps = {
  src: string;
  className?: string;
} & React.VideoHTMLAttributes<HTMLVideoElement>;

export default function LazyVideo({ src, className, ...props }: LazyVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const inView = useInView(ref, { once: true, margin: '200px' });

  return (
    <video
      ref={ref}
      className={className}
      src={inView ? src : undefined}
      muted
      autoPlay
      loop
      playsInline
      preload={inView ? 'auto' : 'none'}
      {...props}
    />
  );
}
