import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';

export default function AboutSection() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-100px' });

  return (
    <section className="bg-black bg-[radial-gradient(ellipse_at_top,_rgba(255,255,255,0.03)_0%,_transparent_70%)] pt-32 md:pt-44 pb-10 md:pb-14 px-6 overflow-hidden">
      <div ref={ref}>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-white/40 text-sm tracking-widest uppercase"
        >
          About Us
        </motion.p>

        <motion.h2
          initial={{ opacity: 0, y: 40 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="font-['Instrument_Serif'] text-4xl md:text-6xl lg:text-7xl text-white leading-[1.1] tracking-tight mt-6"
        >
          Pioneering <em className="italic text-white/60">ideas</em> for
          <br className="hidden md:block" />{' '}
          <em className="italic text-white/60">
            minds that then create, build, and inspire.
          </em>
        </motion.h2>
      </div>
    </section>
  );
}
