/** The tabs of the product page when the scripts of Magento are removed. */
document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    const titles = document.querySelectorAll('.data.item.title');

    titles.forEach(title => title.addEventListener('click', function () {
        const link = title.querySelector('a');
        const content = link && document.getElementById(link.getAttribute('href').replace('#', ''));
        if (!content) {
            return;
        }
        document.querySelectorAll('.data.item.content').forEach(other => { other.style.display = 'none'; });
        titles.forEach(other => other.classList.remove('active'));
        content.style.display = 'block';
        title.classList.add('active');
    }));
});
