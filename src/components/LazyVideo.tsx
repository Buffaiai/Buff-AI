import { useEffect, useRef } from 'react';
import { useInView } from 'framer-motion';

type LazyVideoProps = {
  src: string;
  className?: string;
} & React.VideoHTMLAttributes<HTMLVideoElement>;

export default function LazyVideo({ src, className, ...props }: LazyVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const inView = useInView(videoRef, { once: true, margin: '200px' });

  useEffect(() => {
    const video = videoRef.current;
    if (inView && video) {
      // src 动态设置后，autoPlay 不会自动触发，需手动 play
      video.load();
      video.play().catch(() => {
        // 浏览器策略阻止自动播放时忽略
      });
    }
  }, [inView]);

  return (
    <video
      ref={videoRef}
      className={className}
      src={inView ? src : undefined}
      muted
      loop
      playsInline
      preload={inView ? 'auto' : 'none'}
      {...props}
    />
  );
}
