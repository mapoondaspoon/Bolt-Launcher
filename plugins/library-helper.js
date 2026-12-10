/*
 * Bolt plugin starter: copy this file, give it a new name, and edit the panel.
 * Plugin files are loaded when you open the Plugins tab.
 */
registerBoltPlugin({
  manifest: {
    id: 'library-helper',
    name: 'Library Helper',
    version: '1.0.0',
    description: 'A tiny example showing how to build a Bolt plugin panel.'
  },
  activate(api) {
    api.addAction({
      label: 'Refresh library',
      run: async () => {
        const games = await api.getGames();
        api.notify(`Library ready: ${games.length} game${games.length === 1 ? '' : 's'}.`);
      }
    });

    api.addPanel({
      title: 'Library overview',
      render(container) {
        const message = document.createElement('p');
        const refresh = document.createElement('button');
        refresh.className = 'gh';
        refresh.textContent = 'Load game count';
        refresh.onclick = async () => {
          refresh.disabled = true;
          try {
            const games = await api.getGames();
            message.textContent = `Bolt currently has ${games.length} game${games.length === 1 ? '' : 's'} in its library.`;
          } catch (error) {
            message.textContent = error.message;
          } finally {
            refresh.disabled = false;
          }
        };
        container.append(refresh, message);
      }
    });
  }
});
