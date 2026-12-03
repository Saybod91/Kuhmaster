import { initCookies } from '../../components/cookies/cookies.js';
import { initProjects } from '../../components/projects/projects.js';
import { initQuiz } from '../../components/quiz/quiz.js';
import { initFeedback } from '../../components/feedback/feedback.js';
import { initRealization } from '../../components/realization/realization.js';
import { initWorks } from '../../components/works/works.js';
import { initHeader } from '../../components/header/header.js';
import { initAboutStory } from '../../components/about/about.js';
import { initMotion } from './motion.js';

initCookies();
initWorks();
initProjects();
initQuiz();
initFeedback();
initRealization();
initHeader();
initAboutStory();
initMotion();
