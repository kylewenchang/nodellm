'use client';

import { useEffect, useState } from 'react';

export default function Home() {
  const [testResults, setTestResults] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const runTest = async (testType: 'simple' | 'combine') => {
    setIsLoading(true);
    setTestResults(`Running ${testType} workflow test...\n`);
    
    try {
      const { testSimpleWorkflow, testCombineWorkflow } = await import('../lib/test-workflow');
      
      // Capture console output
      const originalLog = console.log;
      const originalError = console.error;
      let output = '';
      
      console.log = (...args) => {
        output += args.join(' ') + '\n';
        originalLog(...args);
      };
      
      console.error = (...args) => {
        output += 'ERROR: ' + args.join(' ') + '\n';
        originalError(...args);
      };

      if (testType === 'simple') {
        await testSimpleWorkflow();
      } else {
        await testCombineWorkflow();
      }
      
      // Restore console
      console.log = originalLog;
      console.error = originalError;
      
      setTestResults(output + '\n✅ Test completed successfully!');
    } catch (error) {
      setTestResults(prev => prev + '\n❌ Test failed: ' + String(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen p-8 font-mono">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Node Workflow System - MVP Test</h1>
        
        <div className="mb-6 space-x-4">
          <button
            onClick={() => runTest('simple')}
            disabled={isLoading}
            className="bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white px-4 py-2 rounded"
          >
            {isLoading ? 'Running Test...' : 'Run Simple Test'}
          </button>
          <button
            onClick={() => runTest('combine')}
            disabled={isLoading}
            className="bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white px-4 py-2 rounded"
          >
            {isLoading ? 'Running Test...' : 'Run Combine Test'}
          </button>
        </div>

        {testResults && (
          <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded">
            <h2 className="font-bold mb-2 text-gray-900 dark:text-gray-100">Test Output:</h2>
            <pre className="whitespace-pre-wrap text-sm text-gray-900 dark:text-gray-100">{testResults}</pre>
          </div>
        )}
        
        <div className="mt-8 text-sm text-gray-600">
          <p><strong>Simple Test:</strong> TextInput → TextOutput</p>
          <p><strong>Combine Test:</strong> TextInput1 + TextInput2 → CombineNode → TextOutput</p>
          <p>Click the buttons above to run tests and see execution results.</p>
        </div>
      </div>
    </div>
  );
}
