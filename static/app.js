// Application Logic for Postgres by Example Static Reader

(function() {
  // Ensure data is loaded
  if (!window.CHAPTERS_DATA) {
    console.error("CHAPTERS_DATA not found. Please ensure data.js is loaded.");
    return;
  }

  // --- State Variables ---
  const sections = window.CHAPTERS_DATA;
  
  // Flatten chapters list for easier navigation and indexing
  const flatChapters = [];
  sections.forEach(sec => {
    sec.chapters.forEach(chap => {
      flatChapters.push({
        ...chap,
        sectionName: sec.section
      });
    });
  });

  // State state object
  const state = {
    currentChapterId: '01',
    completedChapters: JSON.parse(localStorage.getItem('pbe_completed')) || [],
    theme: localStorage.getItem('pbe_theme') || 'dark',
    searchQuery: ''
  };

  // --- DOM Elements ---
  const chapterListContainer = document.getElementById('chapter-list');
  const markdownContainer = document.getElementById('markdown-container');
  const breadcrumbs = document.getElementById('breadcrumbs');
  const navPrev = document.getElementById('nav-prev');
  const navPrevTitle = document.getElementById('nav-prev-title');
  const navNext = document.getElementById('nav-next');
  const navNextTitle = document.getElementById('nav-next-title');
  const btnToggleComplete = document.getElementById('btn-toggle-complete');
  const btnCompleteText = document.getElementById('btn-complete-text');
  const searchBox = document.getElementById('search-box');
  const progressPercent = document.getElementById('progress-percent');
  const progressBarFill = document.getElementById('progress-bar-fill');
  const tocList = document.getElementById('toc-list');
  const btnMobileMenu = document.getElementById('btn-mobile-menu');
  const appSidebar = document.getElementById('app-sidebar');
  const sidebarOverlay = document.getElementById('sidebar-overlay');

  // --- Helper Functions ---
  
  // Slugify utility for TOC IDs
  function slugify(text) {
    return text.toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  // Toggle Theme Utility
  function applyTheme(themeName) {
    document.documentElement.setAttribute('data-theme', themeName);
    state.theme = themeName;
    localStorage.setItem('pbe_theme', themeName);

    // Update theme toggle icons visibility
    const sunIcons = document.querySelectorAll('.sun-icon');
    const moonIcons = document.querySelectorAll('.moon-icon');
    
    if (themeName === 'light') {
      sunIcons.forEach(el => el.style.display = 'none');
      moonIcons.forEach(el => el.style.display = 'block');
    } else {
      sunIcons.forEach(el => el.style.display = 'block');
      moonIcons.forEach(el => el.style.display = 'none');
    }
  }

  // Toggle Mobile Menu
  function toggleMobileMenu(isOpen) {
    if (isOpen) {
      appSidebar.classList.add('open');
      sidebarOverlay.style.display = 'block';
    } else {
      appSidebar.classList.remove('open');
      sidebarOverlay.style.display = 'none';
    }
  }

  // Calculate Course Progress
  function updateProgress() {
    const totalChapters = flatChapters.length;
    if (totalChapters === 0) return;
    
    const completedCount = state.completedChapters.length;
    const percentage = Math.round((completedCount / totalChapters) * 100);
    
    progressPercent.textContent = `${percentage}%`;
    progressBarFill.style.width = `${percentage}%`;
  }

  // Toggle Focus Mode
  function toggleFocusMode() {
    const appContainer = document.querySelector('.app-container');
    const isFocus = appContainer.classList.toggle('focus-mode');
    const btn = document.getElementById('btn-focus-mode');
    
    if (isFocus) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  }

  // Reset Progress
  function resetProgress() {
    const confirmed = confirm("Are you sure you want to reset your learning progress? This will clear all completed checkboxes.");
    if (!confirmed) return;
    
    state.completedChapters = [];
    localStorage.setItem('pbe_completed', JSON.stringify([]));
    
    // Refresh views
    renderSidebar();
    updateProgress();
    updateCompleteButtonState();
  }

  // Download SQL Script for current chapter
  function downloadSQL() {
    const chapter = flatChapters.find(c => c.id === state.currentChapterId);
    if (!chapter) return;

    // Find all SQL code blocks in the markdown
    const sqlRegex = /```sql\n([\s\S]*?)\n```/g;
    let sqlContent = "";
    let match;

    while ((match = sqlRegex.exec(chapter.content)) !== null) {
      sqlContent += `-- Postgres by Example: Chapter ${chapter.id} - ${chapter.title}\n`;
      sqlContent += match[1].trim() + "\n\n";
    }

    if (!sqlContent) {
      alert("No runnable SQL queries found in this chapter.");
      return;
    }

    const blob = new Blob([sqlContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `${chapter.id}-${slugify(chapter.title)}.sql`;
    document.body.appendChild(link);
    link.click();

    // Clean up
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Handle Keyboard Shortcuts
  function handleKeyDown(e) {
    // If typing in input box, ignore shortcuts (except Escape)
    if (document.activeElement === searchBox) {
      if (e.key === 'Escape') {
        searchBox.value = '';
        state.searchQuery = '';
        renderSidebar();
        searchBox.blur();
      }
      return;
    }

    // Ctrl + K or '/' focuses search
    if ((e.ctrlKey && e.key === 'k') || e.key === '/') {
      e.preventDefault();
      searchBox.focus();
      searchBox.select();
      return;
    }

    // Alt + F toggles focus mode
    if (e.altKey && e.key === 'f') {
      e.preventDefault();
      toggleFocusMode();
      return;
    }

    // Alt + C toggles completion
    if (e.altKey && e.key === 'c') {
      e.preventDefault();
      handleToggleComplete();
      return;
    }

    // Arrow keys navigate previous/next chapters
    if (e.key === 'ArrowRight') {
      const currentIndex = flatChapters.findIndex(c => c.id === state.currentChapterId);
      if (currentIndex < flatChapters.length - 1) {
        window.location.hash = `#${flatChapters[currentIndex + 1].id}`;
      }
    } else if (e.key === 'ArrowLeft') {
      const currentIndex = flatChapters.findIndex(c => c.id === state.currentChapterId);
      if (currentIndex > 0) {
        window.location.hash = `#${flatChapters[currentIndex - 1].id}`;
      }
    }
  }

  // --- Rendering UI Parts ---

  // Render Sidebar Chapters List
  function renderSidebar() {
    chapterListContainer.innerHTML = '';
    
    const query = state.searchQuery.toLowerCase().trim();
    
    sections.forEach(sec => {
      // Filter chapters inside section if searching
      const matchingChapters = sec.chapters.filter(chap => {
        if (!query) return true;
        return chap.title.toLowerCase().includes(query) || 
               chap.content.toLowerCase().includes(query);
      });

      if (matchingChapters.length === 0) return; // Skip empty section in search

      // Section header
      const secEl = document.createElement('div');
      secEl.className = 'section-group';
      
      const secTitle = document.createElement('div');
      secTitle.className = 'section-title';
      secTitle.textContent = sec.section;
      secEl.appendChild(secTitle);
      
      // Section chapters
      matchingChapters.forEach(chap => {
        const isCompleted = state.completedChapters.includes(chap.id);
        const isActive = state.currentChapterId === chap.id;
        
        const item = document.createElement('a');
        item.className = 'chapter-item';
        if (isCompleted) item.classList.add('completed');
        if (isActive) item.classList.add('active');
        item.href = `#${chap.id}`;
        
        // Build title structure
        const titleContainer = document.createElement('div');
        titleContainer.className = 'chapter-link-title';
        
        const number = document.createElement('span');
        number.className = 'chapter-number';
        number.textContent = chap.id;
        
        const titleSpan = document.createElement('span');
        titleSpan.textContent = chap.title;
        
        titleContainer.appendChild(number);
        titleContainer.appendChild(titleSpan);
        
        // Build status checkbox indicator (SVG checklist)
        const statusDot = document.createElement('div');
        statusDot.className = 'chapter-status-dot';
        statusDot.innerHTML = `
          <svg viewBox="0 0 24 24">
            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
          </svg>
        `;
        
        item.appendChild(titleContainer);
        item.appendChild(statusDot);
        
        // Mobile tap behavior: auto-close sidebar on click
        item.addEventListener('click', () => {
          toggleMobileMenu(false);
        });

        secEl.appendChild(item);
      });
      
      chapterListContainer.appendChild(secEl);
    });

    if (chapterListContainer.children.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.padding = '2rem 1.5rem';
      emptyMsg.style.fontSize = '0.9rem';
      emptyMsg.style.color = 'var(--text-muted)';
      emptyMsg.style.textAlign = 'center';
      emptyMsg.textContent = 'No matching chapters found.';
      chapterListContainer.appendChild(emptyMsg);
    }
  }

  // Rewrite internal links so they navigate within the Single Page App
  function preprocessMarkdown(content) {
    let processed = content;
    
    // 1. Rewrite relative links referencing markdown files (e.g. psql-basics.md or 02-psql-basics.md)
    processed = processed.replace(/\[([^\]]+)\]\(([^/)\\]+\.md)\)/g, (match, text, url) => {
      // Find chapter by matching digits or relative name
      const prefixMatch = url.match(/^(\d+)-/);
      if (prefixMatch) {
        return `[${text}](#${prefixMatch[1]})`;
      }
      const chap = flatChapters.find(c => c.filename.includes(url));
      if (chap) {
        return `[${text}](#${chap.id})`;
      }
      return match;
    });

    // 2. Rewrite back to table of contents links
    processed = processed.replace(/\[([^\]]+)\]\(\.\.\/README\.md\)/g, '[$1](#01)');
    processed = processed.replace(/\[([^\]]+)\]\(README\.md\)/g, '[$1](#01)');

    // 3. Rewrite relative source code SQL links to point to the GitHub repository directly
    processed = processed.replace(/\[([^\]]+)\]\(\.\.\/source\/([^)]+)\)/g, 
      '[$1](https://github.com/boringcollege/postgres-by-example/blob/main/source/$2)');
    processed = processed.replace(/\[([^\]]+)\]\(source\/([^)]+)\)/g, 
      '[$1](https://github.com/boringcollege/postgres-by-example/blob/main/source/$2)');

    return processed;
  }

  // Render the current Chapter content
  function renderChapter() {
    if (state.currentChapterId === 'privacy') {
      renderPrivacyPolicy();
      return;
    }

    // Restore completion controls visibility when switching back from privacy policy
    btnToggleComplete.style.display = 'flex';
    const resetBtn = document.getElementById('btn-reset-progress');
    if (resetBtn) resetBtn.style.display = 'block';

    const chapter = flatChapters.find(c => c.id === state.currentChapterId);
    if (!chapter) {
      console.warn(`Chapter ID ${state.currentChapterId} not found. Defaulting to 01.`);
      state.currentChapterId = '01';
      window.location.hash = '#01';
      return;
    }

    // Scroll reader view back to top
    document.getElementById('reader-body-container').scrollTop = 0;

    // Update Breadcrumbs
    breadcrumbs.innerHTML = `${chapter.sectionName} <span>/</span> Chapter ${chapter.id}: ${chapter.title}`;
    
    // Update Document Title
    document.title = `Postgres by Example - ${chapter.title}`;

    // Estimate Reading Time
    const wordCount = chapter.content.split(/\s+/).length;
    const readingTime = Math.max(1, Math.ceil(wordCount / 200));

    // Generate visual meta header
    const metaHtml = `
      <div class="chapter-meta">
        <span>
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>
          ${readingTime} min read
        </span>
        <span>
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>
          PostgreSQL Lesson
        </span>
      </div>
    `;

    // Process and Render Markdown
    const processedContent = preprocessMarkdown(chapter.content);
    markdownContainer.innerHTML = metaHtml + marked.parse(processedContent);

    // Apply Code Block Formatting & Copy Utility
    formatCodeBlocks();

    // Trigger syntax highlighting via Prism
    if (window.Prism) {
      Prism.highlightAllUnder(markdownContainer);
    }

    // Generate TOC
    generateTOC();

    // Update Next/Previous navigation buttons
    updateNavigationButtons();

    // Update the Mark as Completed Button Status
    updateCompleteButtonState();

    // Update Sidebar Highlight
    const sidebarItems = document.querySelectorAll('.chapter-item');
    sidebarItems.forEach(item => {
      const href = item.getAttribute('href');
      if (href === `#${chapter.id}`) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });
  }

  // Render the Privacy Policy page content
  function renderPrivacyPolicy() {
    // Scroll reader view back to top
    document.getElementById('reader-body-container').scrollTop = 0;

    // Update Breadcrumbs
    breadcrumbs.innerHTML = `Legal <span>/</span> Privacy Policy`;
    
    // Update Document Title
    document.title = `Postgres by Example - Privacy Policy`;

    // Render Privacy Policy content
    const privacyContent = `
# Privacy Policy

Your privacy is important to us. This privacy policy explains what personal data is processed, how it is processed, and for what purposes.

## Information We Collect
Postgres by Example is a fully static educational resource. We **do not** run any backend servers, track your personal information, or collect analytics. 

## Local Storage
We use the browser's local storage feature to store your course progress locally on your device. This data includes:
- Storing which chapters you have checked off as "completed".
- Storing your current light or dark theme preference.

This data never leaves your device and is not shared with us or any third parties. You can clear this data at any time by clicking the "Reset Course Progress" button or clearing your browser's data.

## External Links
Our site contains links to other web resources, such as GitHub, PyPI, Medium, and social media handles. We are not responsible for the privacy practices or the content of third-party sites.

## Attribution & Inspiration
This website is inspired by the original [postgres-by-example](https://github.com/boringcollege/postgres-by-example) repository created by [Dariush Abbasi (@dariubs)](https://github.com/dariubs). All tutorial content and lesson chapters originate from their work.

## Changes to this Policy
We may update this policy from time to time. Any changes will be posted directly on this page.

*Last updated: July 2026*
    `;

    markdownContainer.innerHTML = marked.parse(privacyContent);

    // Hide Next/Previous navigation buttons on the privacy page
    navPrev.style.visibility = 'hidden';
    navNext.style.visibility = 'hidden';

    // Disable Mark as Completed Button Status
    btnToggleComplete.style.display = 'none';
    const resetBtn = document.getElementById('btn-reset-progress');
    if (resetBtn) resetBtn.style.display = 'none';

    // Clear TOC List
    tocList.innerHTML = '<li><span class="toc-link" style="color: var(--text-muted); font-style: italic;">No outline available</span></li>';

    // Update Sidebar Highlight: remove active highlight from chapters
    const sidebarItems = document.querySelectorAll('.chapter-item');
    sidebarItems.forEach(item => {
      item.classList.remove('active');
    });
  }

  // Wrap code blocks in custom divs and append copy button
  function formatCodeBlocks() {
    const preElements = markdownContainer.querySelectorAll('pre');
    preElements.forEach(pre => {
      const code = pre.querySelector('code');
      if (!code) return;

      // Extract coding language
      let lang = 'text';
      const classes = code.className.split(' ');
      for (const cls of classes) {
        if (cls.startsWith('language-')) {
          lang = cls.replace('language-', '');
          break;
        }
      }

      // Create container wrapper
      const wrapper = document.createElement('div');
      wrapper.className = 'code-block-wrapper';

      const header = document.createElement('div');
      header.className = 'code-block-header';

      const label = document.createElement('span');
      label.className = 'code-lang-label';
      label.textContent = lang;

      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn-copy';
      copyBtn.innerHTML = `
        <svg viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>
        <span>Copy</span>
      `;

      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(code.textContent).then(() => {
          copyBtn.querySelector('span').textContent = 'Copied!';
          copyBtn.innerHTML = `
            <svg viewBox="0 0 24 24" style="fill: var(--success);"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
            <span style="color: var(--success);">Copied!</span>
          `;
          setTimeout(() => {
            copyBtn.innerHTML = `
              <svg viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>
              <span>Copy</span>
            `;
          }, 2000);
        });
      });

      header.appendChild(label);
      header.appendChild(copyBtn);

      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(header);
      wrapper.appendChild(pre);
    });
  }

  // Populate Table of Contents Right Panel
  function generateTOC() {
    tocList.innerHTML = '';
    
    // Find all H2 and H3 headings
    const headings = markdownContainer.querySelectorAll('h2, h3');
    
    if (headings.length === 0) {
      const item = document.createElement('li');
      item.className = 'toc-link';
      item.style.color = 'var(--text-muted)';
      item.style.fontStyle = 'italic';
      item.textContent = 'No subheadings';
      tocList.appendChild(item);
      return;
    }

    headings.forEach((heading, index) => {
      // Assign slug ID if not present
      if (!heading.id) {
        heading.id = slugify(heading.textContent) || `heading-${index}`;
      }

      const item = document.createElement('li');
      
      const link = document.createElement('a');
      link.className = 'toc-link';
      link.textContent = heading.textContent;
      link.href = `#${state.currentChapterId}`; // Keep URL hash to current chapter
      
      // Indent H3 items slightly
      if (heading.tagName.toLowerCase() === 'h3') {
        link.style.paddingLeft = '0.75rem';
        link.style.fontSize = '0.8rem';
      }

      link.addEventListener('click', (e) => {
        e.preventDefault();
        heading.scrollIntoView({ behavior: 'smooth' });
      });

      item.appendChild(link);
      tocList.appendChild(item);
    });
  }

  // Manage Nav Cards at the bottom of the page
  function updateNavigationButtons() {
    const currentIndex = flatChapters.findIndex(c => c.id === state.currentChapterId);
    
    // Previous Chapter card
    if (currentIndex > 0) {
      const prevChap = flatChapters[currentIndex - 1];
      navPrev.style.visibility = 'visible';
      navPrev.href = `#${prevChap.id}`;
      navPrevTitle.textContent = prevChap.title;
    } else {
      navPrev.style.visibility = 'hidden';
    }

    // Next Chapter card
    if (currentIndex < flatChapters.length - 1) {
      const nextChap = flatChapters[currentIndex + 1];
      navNext.style.visibility = 'visible';
      navNext.href = `#${nextChap.id}`;
      navNextTitle.textContent = nextChap.title;
    } else {
      navNext.style.visibility = 'hidden';
    }
  }

  // Update completion button visuals
  function updateCompleteButtonState() {
    const isCompleted = state.completedChapters.includes(state.currentChapterId);
    if (isCompleted) {
      btnToggleComplete.classList.add('active');
      btnCompleteText.textContent = 'Completed';
    } else {
      btnToggleComplete.classList.remove('active');
      btnCompleteText.textContent = 'Mark as Completed';
    }
  }

  // --- Action Handlers ---

  // Handle Mark Complete Toggling
  function handleToggleComplete() {
    const index = state.completedChapters.indexOf(state.currentChapterId);
    const itemEl = document.querySelector(`.chapter-item[href="#${state.currentChapterId}"]`);

    if (index === -1) {
      // Mark as completed
      state.completedChapters.push(state.currentChapterId);
      if (itemEl) itemEl.classList.add('completed');
    } else {
      // Remove completion status
      state.completedChapters.splice(index, 1);
      if (itemEl) itemEl.classList.remove('completed');
    }

    localStorage.setItem('pbe_completed', JSON.stringify(state.completedChapters));
    
    updateCompleteButtonState();
    updateProgress();
  }

  // Router listener on hash changes
  function handleRouting() {
    let hash = window.location.hash.replace('#', '');
    
    // Check if it's the privacy policy page
    if (hash === 'privacy') {
      state.currentChapterId = 'privacy';
      renderChapter();
      return;
    }
    
    // If hash contains path parameters, parse just the ID prefix (e.g. 02-psql-basics -> 02)
    if (hash.includes('-') && isNaN(hash)) {
      const parts = hash.split('-');
      if (!isNaN(parts[0])) {
        hash = parts[0];
      }
    }

    // Default routing
    if (!hash) {
      hash = '01';
      window.location.hash = '#01';
    }

    // Normalize IDs to two-digit format (e.g. #3 -> 03)
    if (hash.length === 1 && !isNaN(hash)) {
      hash = '0' + hash;
      window.location.hash = '#' + hash;
    }

    state.currentChapterId = hash;
    renderChapter();
  }

  // --- Initialize Event Listeners & Boot ---
  
  function init() {
    // Theme setup
    applyTheme(state.theme);

    // Bind theme buttons
    const themeToggles = document.querySelectorAll('.btn-theme-toggle');
    themeToggles.forEach(toggle => {
      toggle.addEventListener('click', () => {
        const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
        applyTheme(nextTheme);
      });
    });

    // Mobile menu binds
    btnMobileMenu.addEventListener('click', () => toggleMobileMenu(true));
    sidebarOverlay.addEventListener('click', () => toggleMobileMenu(false));

    // Bind complete button
    btnToggleComplete.addEventListener('click', handleToggleComplete);

    // Bind focus mode button
    const btnFocusMode = document.getElementById('btn-focus-mode');
    if (btnFocusMode) {
      btnFocusMode.addEventListener('click', toggleFocusMode);
    }

    // Bind download SQL button
    const btnDownloadSql = document.getElementById('btn-download-sql');
    if (btnDownloadSql) {
      btnDownloadSql.addEventListener('click', downloadSQL);
    }

    // Bind reset progress button
    const btnResetProgress = document.getElementById('btn-reset-progress');
    if (btnResetProgress) {
      btnResetProgress.addEventListener('click', resetProgress);
    }

    // Search query box listener
    searchBox.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderSidebar();
    });

    // Register Keyboard Shortcuts
    window.addEventListener('keydown', handleKeyDown);

    // Register Hash Change Router
    window.addEventListener('hashchange', handleRouting);

    // Boot view renders
    renderSidebar();
    handleRouting();
    updateProgress();
  }

  // Launch application
  init();

})();
