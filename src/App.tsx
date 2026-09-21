import { Routes, Route } from 'react-router-dom';
import HomePage from '@/pages/HomePage';
import SkillPage from '@/pages/SkillPage';
import AboutPage from '@/pages/AboutPage';
import BuffAiPage from '@/pages/BuffAiPage';
import CtaFooter from '@/components/CtaFooter';

// AI 独立站:该域名下所有路径都直接是对话页面
const IS_AI_HOST = window.location.hostname === 'ai.buffapi.cn';

function App() {
  if (IS_AI_HOST) {
    return (
      <Routes>
        <Route path="*" element={<BuffAiPage />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/skill" element={<SkillPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/buffai" element={<BuffAiPage />} />
      <Route
        path="/cta-preview"
        element={
          <main className="bg-black min-h-screen">
            <CtaFooter />
          </main>
        }
      />
    </Routes>
  );
}

export default App;
