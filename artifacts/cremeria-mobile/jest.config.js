module.exports = {
  testEnvironment: 'node',
  transform: {
    '\\.[jt]sx?$': [
      'babel-jest',
      { configFile: './babel.config.js' },
    ],
  },
  testMatch: ['**/utils/__tests__/**/*.test.ts?(x)'],
};
