ALTER TABLE `links` ADD `icon_image` text REFERENCES images(id) ON DELETE SET NULL;
