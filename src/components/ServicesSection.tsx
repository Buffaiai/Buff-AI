import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import LazyVideo from './LazyVideo';

const SERVICES = [
  {
    video: '/videos/services-1.mp4',
    tag: 'API 中转',
    title: '智能 API 中转引擎',
    description:
      '聚合主流大模型 API，统一调度、负载均衡、自动故障转移，为业务提供稳定、低延迟的 AI 接口服务。',
    link: 'https://sub.buffapi.cn/',
  },
  {
    video: '/videos/services-2.mp4',
    tag: 'AIGC',
    title: 'AIGC 全栈解决方案',
    description:
      '从提示词工程到工作流编排，覆盖文生图、图生视频、智能对话等场景，助力企业快速落地 AI 应用。',
    link: 'https://aigc.buffapi.cn/',
  },
];

export default function ServicesSection() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-100px' });

  return (
    <section className="bg-black bg-[radial-gradient(ellipse_at_center,_rgba(255,255,255,0.02)_0%,_transparent_60%)] py-28 md:py-40 px-6 overflow-hidden">
      <div className="max-w-6xl mx-auto" ref={ref}>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7 }}
          className="flex items-end justify-between mb-12 md:mb-16"
        >
          <h2 className="font-['Instrument_Serif'] text-3xl md:text-5xl text-white tracking-tight">
            核心能力
          </h2>
          <span className="text-white/40 text-sm hidden md:block">平台服务</span>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {SERVICES.map((service, i) => (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 50 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: i * 0.15 }}
              className="liquid-glass rounded-3xl overflow-hidden group"
            >
              <div className="relative aspect-video overflow-hidden">
                <LazyVideo
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  src={service.video}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              </div>

              <div className="p-6 md:p-8">
                <div className="flex items-center justify-between mb-4">
                  <span className="uppercase tracking-widest text-white/40 text-xs">
                    {service.tag}
                  </span>
                  <a
                    href={service.link}
                    className="liquid-glass rounded-full p-2 text-white transition-colors hover:text-white/70"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                </div>
                <h3 className="text-white text-xl md:text-2xl mb-3 tracking-tight">
                  {service.title}
                </h3>
                <p className="text-white/50 text-sm leading-relaxed">
                  {service.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
