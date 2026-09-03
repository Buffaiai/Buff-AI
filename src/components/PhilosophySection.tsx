import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';

const VIDEO_URL = '/videos/philosophy.mp4';

export default function PhilosophySection() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-100px' });

  return (
    <section className="bg-black py-28 md:py-40 px-6 overflow-hidden">
      <div className="max-w-6xl mx-auto" ref={ref}>
        <motion.h2
          initial={{ opacity: 0, y: 40 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8 }}
          className="font-['Instrument_Serif'] text-5xl md:text-7xl lg:text-8xl text-white tracking-tight mb-16 md:mb-24"
        >
          Innovation <em className="italic text-white/40">x</em> Vision
        </motion.h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.8 }}
            className="rounded-3xl overflow-hidden aspect-[4/3]"
          >
            <video
              className="w-full h-full object-cover"
              src={VIDEO_URL}
              muted
              autoPlay
              loop
              playsInline
              preload="auto"
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.8 }}
            className="flex flex-col justify-center"
          >
            <div>
              <p className="text-white/40 text-xs tracking-widest uppercase mb-4">
                选择你的空间
              </p>
              <p className="text-white/70 text-base md:text-lg leading-relaxed">
                每一次意义深远的突破都源于严谨的战略与卓越的创意愿景的交汇。我们正是在这十字路口运作，将大胆的构想转化为切实可行的成果，从而感动人心，重塑行业格局。
              </p>
            </div>

            <div className="w-full h-px bg-white/10 my-8 md:my-10" />

            <div>
              <p className="text-white/40 text-xs tracking-widest uppercase mb-4">
                塑造未来
              </p>
              <p className="text-white/70 text-base md:text-lg leading-relaxed">
                我们相信，当好奇心与信念相遇，便能诞生最优秀的作品。我们的流程旨在发掘隐藏的机遇，并将它们转化为能够经久不衰、令人回味无穷的体验。
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
