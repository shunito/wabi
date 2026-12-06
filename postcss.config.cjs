module.exports = {
  plugins: {
    'postcss-preset-env': {
      features: {
        'cascade-layers': false,
        'light-dark-function': false,
        'oklab-function': false,
      },
    },
    autoprefixer: {},
    'css-declaration-sorter': {
      order: 'smacss',
    },
  },
};
