module.exports = {
  plugins: {
    'postcss-preset-env': {
      features: {
        'cascade-layers': false,
      },
    },
    autoprefixer: {},
    'css-declaration-sorter': {
      order: 'smacss',
    },
  },
};
