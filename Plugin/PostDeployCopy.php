<?php

namespace React\React\Plugin;

use Magento\Deploy\Service\DeployStaticContent;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\WriteInterface;
use Psr\Log\LoggerInterface;

/**
 * Plugin to copy custom static files after deployment
 */
class PostDeployCopy
{
    /**
     * @var Filesystem
     */
    private $filesystem;

    /**
     * @var LoggerInterface
     */
    private $logger;

    /**
     * @var WriteInterface
     */
    private $staticDirectory;
    
    /**
     * @param Filesystem $filesystem
     * @param LoggerInterface $logger
     */
    public function __construct(
        Filesystem $filesystem,
        LoggerInterface $logger
    ) {
        $this->filesystem = $filesystem;
        $this->logger = $logger;
        $this->staticDirectory = $filesystem->getDirectoryWrite(DirectoryList::STATIC_VIEW);
    }

    /**
     * After plugin for deploy method
     *
     * @param DeployStaticContent $subject
     * @param void $result
     * @param array $options
     * @return void
     */
    public function afterDeploy(DeployStaticContent $subject, $result, array $options)
    {
        try {
            $this->copyCustomStaticFiles();
            $this->logger->info('Custom static files copied successfully after deployment');
        } catch (\Throwable $e) {
            $this->logger->error('Failed to copy custom static files: ' . $e->getMessage());
        }
    }

    /**
     * Copy custom static files from module to main static directory
     */
    private function copyCustomStaticFiles()
    {
        $sourcePath = dirname(__DIR__) . '/pub/static';
        $targetPath = BP . '/pub/static';
        if (!is_dir($sourcePath)) {
            $this->logger->warning('Source directory does not exist: ' . $sourcePath);
            return;
        }

        $this->copyDirectory($sourcePath, $targetPath);
        $this->copyKnockout($sourcePath . '/frontend/Magento/luma/en_US/knockoutjs', $targetPath);
    }

    /**
     * Our Knockout replaces the one of every theme and language, minified where the shop minifies its scripts
     */
    private function copyKnockout(string $source, string $static): void
    {
        // GLOB_BRACE does not exist on Alpine Linux
        $files = $static . '/frontend/*/*/*/knockoutjs/knockout';
        foreach (array_merge(glob($files . '.js') ?: [], glob($files . '.min.js') ?: []) as $file) {
            if (is_file($source . '/' . basename($file))) {
                $this->copyFile($source . '/' . basename($file), $file);
                $this->saveIntegrity(
                    substr($file, strlen($static) + 1),
                    'sha256-' . base64_encode(hash_file('sha256', $file, true))
                );
            }
        }
    }

    /**
     * Magento keeps a hash of every script and the checkout page tells it to the browser (Subresource Integrity).
     * A file that is replaced after the deploy needs its new hash there, or the browser refuses the file.
     * A Magento without this check has no such classes and needs nothing
     *
     * @param string $path the file from pub/static, as frontend/Magento/luma/en_US/knockoutjs/knockout.js
     */
    protected function saveIntegrity(string $path, string $hash): void
    {
        $pool = 'Magento\\Csp\\Model\\SubresourceIntegrityRepositoryPool';
        $factory = 'Magento\\Csp\\Model\\SubresourceIntegrityFactory';
        if (!class_exists($pool) || !class_exists($factory)) {
            return;
        }
        try {
            $objects = \Magento\Framework\App\ObjectManager::getInstance();
            $integrity = $objects->get($factory)->create(['data' => ['hash' => $hash, 'path' => $path]]);
            foreach ($this->integrityStorages($objects->get($pool), $path) as $storage) {
                $storage->save($integrity);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Failed to save the integrity hash of ' . $path . ': ' . $e->getMessage());
        }
    }

    /**
     * Where Magento keeps the hash of the file: under the area in 2.4.7 and 2.4.8, under the theme and language later
     *
     * @param object $pool \Magento\Csp\Model\SubresourceIntegrityRepositoryPool
     */
    protected function integrityStorages(object $pool, string $path): array
    {
        $parts = explode('/', $path);
        $theme = $pool->get(implode('/', array_slice($parts, 0, 4)));
        $known = array_filter(
            [$pool->get($parts[0]), $theme],
            static fn ($storage) => $storage->getByPath($path) !== null
        );

        return $known ?: [$theme];
    }

    /**
     * Recursively copy directory contents
     *
     * @param string $source
     * @param string $destination
     */
    private function copyDirectory($source, $destination)
    {

        $dir = opendir($source);
        while (($file = readdir($dir)) !== false) {
            if ($file === '.' || $file === '..') {
                continue;
            }

            $sourcePath = $source . '/' . $file;
            $destPath = $destination . '/' . $file;

            if (is_dir($sourcePath)) {
                $this->copyDirectory($sourcePath, $destPath);
            } else {
                $this->copyFile($sourcePath, $destPath);
            }
        }
        closedir($dir);
    }

    /**
     * Copy a single file
     *
     * @param string $source
     * @param string $destination
     */
    private function copyFile($source, $destination)
    {
        $destinationDir = dirname($destination);
        if (!is_dir($destinationDir)) {
            mkdir($destinationDir, 0755, true);
        }

        // In the developer mode the files are links to their sources, a copy through a link would overwrite the source
        if (is_link($destination)) {
            unlink($destination);
        }

        if (copy($source, $destination)) {
            $this->logger->debug('Copied file: ' . $source . ' -> ' . $destination);
        } else {
            $this->logger->error('Failed to copy file: ' . $source . ' -> ' . $destination);
        }
    }
}